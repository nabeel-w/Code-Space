import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Sandbox } from "@vercel/sandbox";
import type { LiveKind } from "@/db/schema";
import { env } from "@/env";
import { getTemplate, type TemplateId } from "@/lib/templates";
import { JAIL, RUNNER } from "../engine/job";
import { EngineError } from "../engine/types";
import type { Launch, LiveHost, ProjectFiles } from "./host";
import { LIVE_LIMITS, READY_MS } from "./limits";

const PORT = 3000;
const DIR = "/vercel/live";
const BIN = "/usr/local/bin:/usr/bin:/bin";

const SNAPSHOTS = {
  preview: "SANDBOX_PREVIEW_SNAPSHOT_ID",
  terminal: "SANDBOX_SNAPSHOT_ID",
} as const satisfies Record<LiveKind, string>;

// Listed in outputFileTracingIncludes, so it ships with the server build.
let guard: Promise<string> | undefined;
const loadGuard = () =>
  (guard ??= readFile(join(process.cwd(), "src/server/live/guard.mjs"), "utf8"));

const root = (template: TemplateId) => `/srv/${getTemplate(template).project}`;
const toWrites = (template: TemplateId, files: ProjectFiles) =>
  Object.entries(files).map(([path, content]) => ({ path: `${root(template)}/${path}`, content }));

/** The server to start. The user's variables come first, so they cannot replace ours. */
function serverFor(launch: Launch) {
  if (launch.kind === "preview") {
    return {
      command: getTemplate(launch.template).command,
      cwd: root(launch.template),
      env: { ...launch.env, PATH: BIN, HOME: "/tmp/runner", NEXT_TELEMETRY_DISABLED: "1" },
    };
  }
  return {
    command: ["node", "/opt/terminal/server.mjs"],
    cwd: "/work",
    env: {
      ...launch.env,
      PATH: BIN,
      HOME: "/work",
      LANG: "C.UTF-8",
      TERMINAL_KEY: launch.key,
      TERMINAL_ORIGIN: launch.origin,
    },
  };
}

async function waitUntilReady(url: string): Promise<void> {
  const deadline = Date.now() + READY_MS;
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
  throw new EngineError("The server in the sandbox did not start in time.");
}

export const vercelLiveHost: LiveHost = {
  async start(name, launch, timeoutMs) {
    const variable = SNAPSHOTS[launch.kind];
    const snapshotId = env()[variable];
    if (!snapshotId)
      throw new EngineError(`${variable} is not set. Run \`pnpm sandbox:snapshot\`.`);
    const { vcpus, cpuSeconds } = LIVE_LIMITS[launch.kind];

    let sandbox: Sandbox | undefined;
    try {
      sandbox = await Sandbox.create({
        name,
        source: { type: "snapshot", snapshotId },
        region: env().SANDBOX_REGION,
        resources: { vcpus },
        timeout: timeoutMs,
        ports: [PORT],
        networkPolicy: "deny-all",
        persistent: false,
        tags: { app: "code-space", kind: launch.kind },
      });
      // Vercel keeps command arguments, so the user's variables travel in a file instead.
      const config = { ...serverFor(launch), user: RUNNER, jail: JAIL, cpuSeconds, port: PORT };
      await sandbox.writeFiles([
        ...(launch.kind === "preview" ? toWrites(launch.template, launch.files) : []),
        { path: `${DIR}/guard.mjs`, content: await loadGuard(), mode: 0o600 },
        { path: `${DIR}/config.json`, content: JSON.stringify(config), mode: 0o600 },
      ]);
      await sandbox.runCommand({
        cmd: "node",
        args: [`${DIR}/guard.mjs`, `${DIR}/config.json`],
        sudo: true,
        detached: true,
      });
      const url = sandbox.domain(PORT);
      await waitUntilReady(url);
      return url;
    } catch (cause) {
      await sandbox?.stop().catch(() => {});
      if (cause instanceof EngineError) throw cause;
      throw new EngineError(`Could not start the ${launch.kind}.`, { cause });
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
