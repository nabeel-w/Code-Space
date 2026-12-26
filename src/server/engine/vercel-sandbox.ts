import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Sandbox } from "@vercel/sandbox";
import { env } from "@/env";
import { createJob, readResult } from "./job";
import { LIMITS } from "./limits";
import { EngineError, type Execution, type Executor, type RunRequest } from "./types";

// Listed in outputFileTracingIncludes, so it ships with the server build.
let driver: Promise<string> | undefined;
const loadDriver = () =>
  (driver ??= readFile(join(process.cwd(), "src/server/engine/driver.mjs"), "utf8"));

const DIR = "/vercel/job";

/** Runs each request in its own microVM: no network, no secrets, never reused. */
export const vercelSandbox: Executor = {
  async execute(request: RunRequest): Promise<Execution> {
    const { SANDBOX_SNAPSHOT_ID, SANDBOX_REGION } = env();
    if (!SANDBOX_SNAPSHOT_ID) {
      throw new EngineError("SANDBOX_SNAPSHOT_ID is not set. Run `pnpm sandbox:snapshot`.");
    }

    const started = Date.now();
    let sandbox: Sandbox;
    try {
      sandbox = await Sandbox.create({
        source: { type: "snapshot", snapshotId: SANDBOX_SNAPSHOT_ID },
        region: SANDBOX_REGION,
        resources: { vcpus: LIMITS.vcpus },
        timeout: LIMITS.sandboxMs,
        networkPolicy: "deny-all",
        persistent: false,
        tags: { app: "code-space", kind: "run" },
      });
    } catch (cause) {
      throw new EngineError("Could not start a sandbox.", { cause });
    }

    const dispose = async () => {
      const { activeCpuDurationMs, networkTransfer } = await sandbox.stop();
      return {
        cpuMs: Math.round(activeCpuDurationMs ?? 0),
        networkBytes: (networkTransfer?.ingress ?? 0) + (networkTransfer?.egress ?? 0),
        sandboxMs: Date.now() - started,
      };
    };

    try {
      await sandbox.writeFiles([
        { path: `${DIR}/driver.mjs`, content: await loadDriver(), mode: 0o600 },
        { path: `${DIR}/job.json`, content: JSON.stringify(createJob(request)), mode: 0o600 },
      ]);
      const command = await sandbox.runCommand({
        cmd: "node",
        args: [`${DIR}/driver.mjs`, `${DIR}/job.json`],
        sudo: true,
        timeoutMs: LIMITS.compileMs + LIMITS.runMs + 5_000,
      });
      if (command.exitCode !== 0) {
        throw new EngineError(`The sandbox driver failed: ${await command.stderr()}`);
      }
      return { result: readResult(await command.stdout()), dispose };
    } catch (cause) {
      await dispose().catch(() => {});
      if (cause instanceof EngineError) throw cause;
      throw new EngineError("The sandbox failed while running the code.", { cause });
    }
  },
};
