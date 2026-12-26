import { desc, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/db";
import { run } from "@/db/schema";
import { createTestDatabase, createTestUser } from "@/db/testing";
import { EngineError, type RunRequest, type RunResult } from "./engine/types";
import { runCode } from "./runs";

const request: RunRequest = { language: "python", code: "print(1)", stdin: "", args: [], env: {} };
const result: RunResult = {
  status: "success",
  stdout: "1\n",
  stderr: "",
  exitCode: 0,
  signal: null,
  durationMs: 12,
};
const quota = {
  DAILY_CREDITS: 50,
  RUNS_PER_MINUTE: 100,
  BUDGET_CPU_HOURS: 5,
  BUDGET_MEMORY_GB_HOURS: 420,
  BUDGET_SANDBOXES: 5000,
  AGENT_DAILY_USES: 3,
  AGENT_MONTHLY_USES: 300,
};
const usage = { cpuMs: 1500, networkBytes: 9000, sandboxMs: 5000 };

const dispose = vi.fn(async () => usage);
const execute = vi.fn(async () => ({ result, dispose }));
let db: Database;

beforeAll(async () => {
  db = await createTestDatabase();
  await createTestUser(db, "ada");
});
beforeEach(() => void vi.clearAllMocks());

const latest = async () =>
  (await db.select().from(run).where(eq(run.userId, "ada")).orderBy(desc(run.createdAt)))[0];

describe("runCode", () => {
  it("records the result, then the usage once the sandbox stops", async () => {
    const outcome = await runCode({ db, quota, executor: { execute } }, "ada", request);
    expect(outcome).toMatchObject({ kind: "finished", result });
    expect(await latest()).toMatchObject({ status: "success", durationMs: 12, cpuMs: null });

    if (outcome.kind === "finished") await outcome.cleanUp();
    expect(dispose).toHaveBeenCalledOnce();
    expect(await latest()).toMatchObject({ status: "success", ...usage });
  });

  it("never starts a sandbox for blocked code", async () => {
    const outcome = await runCode({ db, quota, executor: { execute } }, "ada", {
      ...request,
      code: 'open("/etc/shadow")',
    });
    expect(outcome.kind).toBe("blocked");
    expect(execute).not.toHaveBeenCalled();
    expect(await latest()).toMatchObject({
      status: "blocked",
      verdict: "block",
      threatScore: 100,
      findings: [expect.objectContaining({ rule: "secret-files", line: 1 })],
    });
  });

  it("runs flagged code and records why it was flagged", async () => {
    const outcome = await runCode({ db, quota, executor: { execute } }, "ada", {
      ...request,
      code: 'os.system("sudo id")',
    });
    expect(outcome.kind).toBe("finished");
    expect(await latest()).toMatchObject({ status: "success", verdict: "flag" });
  });

  it("records a sandbox failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    execute.mockRejectedValueOnce(new EngineError("down"));
    const outcome = await runCode({ db, quota, executor: { execute } }, "ada", request);
    expect(outcome.kind).toBe("unavailable");
    expect(await latest()).toMatchObject({ status: "engine_error", credits: 0 });
  });

  it("does not start a sandbox once a limit is reached", async () => {
    const outcome = await runCode(
      { db, quota: { ...quota, DAILY_CREDITS: 0 }, executor: { execute } },
      "ada",
      request,
    );
    expect(outcome).toMatchObject({ kind: "denied", denial: { reason: "credits" } });
    expect(execute).not.toHaveBeenCalled();
  });
});
