import "server-only";
import { Sandbox } from "@vercel/sandbox";
import { env } from "@/env";
import { getTemplate, type TemplateId } from "@/lib/templates";
import { EngineError } from "../engine/types";
import type { PreviewFiles, PreviewHost } from "./host";
import { PREVIEW_LIMITS } from "./limits";

const PORT = 3000;
const VARIABLES = "/srv/variables.json";

// Vercel keeps command arguments, so the user's variables travel in a file instead.
const LAUNCH = `
const { spawn } = require("node:child_process");
const variables = JSON.parse(require("node:fs").readFileSync("${VARIABLES}", "utf8"));
const [command, ...args] = process.argv.slice(1);
spawn(command, args, { stdio: "inherit", env: { ...variables, ...process.env } });
`;
const root = (template: TemplateId) => `/srv/${getTemplate(template).project}`;
const toWrites = (template: TemplateId, files: PreviewFiles) =>
  Object.entries(files).map(([path, content]) => ({ path: `${root(template)}/${path}`, content }));

async function waitUntilReady(url: string): Promise<void> {
  const deadline = Date.now() + PREVIEW_LIMITS.readyMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(10_000),
        redirect: "manual",
      });
      await response.body?.cancel();
      // A 500 is the dev server reporting a mistake in the user's code, so it is up.
      if (response.status < 502) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new EngineError("The dev server did not start in time.");
}

export const vercelPreviewHost: PreviewHost = {
  async start(name, template, files, variables, timeoutMs) {
    const { SANDBOX_PREVIEW_SNAPSHOT_ID, SANDBOX_REGION } = env();
    if (!SANDBOX_PREVIEW_SNAPSHOT_ID) {
      throw new EngineError("SANDBOX_PREVIEW_SNAPSHOT_ID is not set. Run `pnpm sandbox:snapshot`.");
    }
    let sandbox: Sandbox | undefined;
    try {
      sandbox = await Sandbox.create({
        name,
        source: { type: "snapshot", snapshotId: SANDBOX_PREVIEW_SNAPSHOT_ID },
        region: SANDBOX_REGION,
        resources: { vcpus: PREVIEW_LIMITS.vcpus },
        timeout: timeoutMs,
        ports: [PORT],
        networkPolicy: "deny-all",
        persistent: false,
        tags: { app: "code-space", kind: "preview" },
      });
      await sandbox.writeFiles([
        ...toWrites(template, files),
        { path: VARIABLES, content: JSON.stringify(variables) },
      ]);
      await sandbox.runCommand({
        cmd: "sudo",
        // env -i: apart from their own variables, the user's code gets only these.
        args: [
          ...["-u", "runner", "env", "-i"],
          ...["PATH=/usr/local/bin:/usr/bin:/bin", "HOME=/tmp/runner", "NEXT_TELEMETRY_DISABLED=1"],
          ...["node", "-e", LAUNCH, "--", ...getTemplate(template).command],
        ],
        cwd: root(template),
        detached: true,
      });
      const url = sandbox.domain(PORT);
      await waitUntilReady(url);
      return url;
    } catch (cause) {
      await sandbox?.stop().catch(() => {});
      if (cause instanceof EngineError) throw cause;
      throw new EngineError("Could not start the preview.", { cause });
    }
  },

  async write(name, template, files) {
    const sandbox = await Sandbox.get({ name });
    await sandbox.writeFiles(toWrites(template, files));
  },

  async extend(name, byMs) {
    const sandbox = await Sandbox.get({ name });
    await sandbox.extendTimeout(byMs);
  },

  async stop(name) {
    const sandbox = await Sandbox.get({ name });
    const { activeCpuDurationMs, networkTransfer } = await sandbox.stop();
    // The sandbox's totals are only filled in some time later, so do not read them here.
    if (activeCpuDurationMs === undefined) throw new Error("The provider reported no CPU time.");
    return {
      cpuMs: Math.round(activeCpuDurationMs),
      networkBytes: (networkTransfer?.ingress ?? 0) + (networkTransfer?.egress ?? 0),
      sandboxMs: Date.now() - sandbox.createdAt.getTime(),
    };
  },

  async finalUsage(name) {
    const sandbox = await Sandbox.get({ name });
    if (sandbox.status !== "stopped") return null;
    const { totalActiveCpuDurationMs, totalDurationMs } = sandbox;
    if (!totalActiveCpuDurationMs || !totalDurationMs) {
      throw new Error("The provider has not reported the totals yet.");
    }
    return {
      cpuMs: Math.round(totalActiveCpuDurationMs),
      networkBytes: (sandbox.totalIngressBytes ?? 0) + (sandbox.totalEgressBytes ?? 0),
      sandboxMs: Math.round(totalDurationMs),
    };
  },
};
