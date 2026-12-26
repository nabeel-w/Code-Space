import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/db";
import { liveSandbox, run } from "@/db/schema";
import { createTestDatabase, createTestUser } from "@/db/testing";
import { isEditablePath, TEMPLATES } from "@/lib/templates";
import { EngineError } from "../engine/types";
import { analyzeFiles } from "../threats/analyze";
import { previewFiles } from "./files";
import type { LiveHost, ProjectFiles } from "./host";
import { FILE_LIMITS, LIVE_LIMITS } from "./limits";
import {
  isLive as isRunning,
  settleExpired,
  startLive,
  stopLive,
  touchLive,
  writePreview,
} from "./sandboxes";

const files = { "src/App.tsx": "export default () => <h1>Hi</h1>;" };
const hostile = { "src/App.tsx": 'require("fs").readFileSync("/etc/shadow")' };
const quota = {
  DAILY_CREDITS: 50,
  RUNS_PER_MINUTE: 100,
  BUDGET_CPU_HOURS: 5,
  BUDGET_MEMORY_GB_HOURS: 420,
  BUDGET_SANDBOXES: 5000,
  AGENT_DAILY_USES: 3,
  AGENT_MONTHLY_USES: 300,
};
const usage = { cpuMs: 4000, networkBytes: 100, sandboxMs: 60_000 };
const start = new Date("2026-12-26T12:00:00Z");
const after = (ms: number) => new Date(start.getTime() + ms);

const host = {
  start: vi.fn<LiveHost["start"]>(),
  write: vi.fn<LiveHost["write"]>(),
  extend: vi.fn<LiveHost["extend"]>(),
  stop: vi.fn<LiveHost["stop"]>(),
  finalUsage: vi.fn<LiveHost["finalUsage"]>(),
};
let db: Database;

beforeAll(async () => {
  db = await createTestDatabase();
  await createTestUser(db, "ada");
  await createTestUser(db, "bob");
});
beforeEach(async () => {
  vi.resetAllMocks();
  host.start.mockResolvedValue("https://x.vercel.run");
  host.stop.mockResolvedValue(usage);
  host.finalUsage.mockResolvedValue(null);
  await db.delete(run);
});

const limits = LIVE_LIMITS.preview;
const startReact = (user: string, project: ProjectFiles, now: Date) =>
  startLive(
    { db, host, quota },
    user,
    "preview",
    () => ({ kind: "preview", template: "react", files: project, env: {} }),
    { template: "react", files: project },
    now,
  );
const startTerminal = (user: string, now: Date) =>
  startLive(
    { db, host, quota },
    user,
    "terminal",
    (id) => ({ kind: "terminal", key: `key-${id}`, origin: "https://app.example", env: {} }),
    {},
    now,
  );
const open = async (user = "ada", now = start) => {
  const outcome = await startReact(user, files, now);
  if (outcome.kind !== "started") throw new Error(`Unexpected ${outcome.kind}`);
  return outcome.live;
};
const runOf = async (id: string) => (await db.select().from(run).where(eq(run.id, id)))[0];
const isLive = async (id: string) =>
  (await db.select().from(liveSandbox).where(eq(liveSandbox.id, id)))[0].stoppedAt === null;

describe("startLive", () => {
  it("starts a sandbox and charges 10 credits", async () => {
    const live = await open();
    expect(live).toMatchObject({
      url: "https://x.vercel.run",
      expiresAt: after(limits.idleMs),
      endsAt: after(limits.sessionMs),
    });
    expect(await runOf(live.id)).toMatchObject({ kind: "preview", credits: 10, status: "success" });
  });

  it("never starts a sandbox for blocked code", async () => {
    const outcome = await startReact("ada", hostile, start);
    expect(outcome.kind).toBe("blocked");
    expect(host.start).not.toHaveBeenCalled();
  });

  it("gives the credits back when the sandbox fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    host.start.mockRejectedValueOnce(new EngineError("down"));
    const outcome = await startReact("ada", files, start);
    expect(outcome.kind).toBe("unavailable");
    expect((await db.select().from(run))[0]).toMatchObject({ status: "engine_error", credits: 0 });
    await expect(open()).resolves.toBeDefined();
  });

  it("replaces the user's previous preview and records its usage", async () => {
    const first = await open();
    const other = await open("bob");
    await open("ada", after(1000));
    expect(host.stop).toHaveBeenCalledExactlyOnceWith(`live-${first.id}`);
    expect(await runOf(first.id)).toMatchObject(usage);
    expect(await isLive(other.id)).toBe(true);
  });

  it("leaves one sandbox running when two start at once", async () => {
    let finishFirst: (url: string) => void = () => {};
    host.start.mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)));
    const slow = startReact("ada", files, start);
    await vi.waitFor(() => expect(host.start).toHaveBeenCalledOnce());
    const second = await open("ada", after(1000));
    expect(host.stop).not.toHaveBeenCalled();

    finishFirst("https://late.vercel.run");
    expect((await slow).kind).toBe("replaced");
    expect(host.stop).toHaveBeenCalledOnce();
    expect(host.stop).not.toHaveBeenCalledWith(`live-${second.id}`);
    expect(await isLive(second.id)).toBe(true);
  });
});

describe("terminals", () => {
  it("run next to a preview, cost 5 credits and have their own limits", async () => {
    const live = await open();
    const outcome = await startTerminal("ada", start);
    if (outcome.kind !== "started") throw new Error(outcome.kind);
    expect(host.stop).not.toHaveBeenCalled();
    expect(outcome.live.endsAt).toEqual(after(LIVE_LIMITS.terminal.sessionMs));
    const { id } = outcome.live;
    expect(host.start.mock.calls[1][1]).toMatchObject({ kind: "terminal", key: `key-${id}` });
    expect(await runOf(id)).toMatchObject({ kind: "terminal", credits: 5, vcpus: 1 });

    expect(await isRunning(db, "ada", id, "terminal", start)).toBe(true);
    expect(await isRunning(db, "bob", id, "terminal", start)).toBe(false);
    expect(await isRunning(db, "ada", live.id, "terminal", start)).toBe(false);
    // Files are for previews.
    expect((await writePreview({ db, host }, "ada", id, files, start)).kind).toBe("gone");
  });
});

describe("a running preview", () => {
  it("stays alive with heartbeats, up to the session limit", async () => {
    const { id } = await open();
    expect(await touchLive({ db, host }, "ada", id, after(60_000))).toEqual(
      after(60_000 + limits.idleMs),
    );
    expect(host.extend).toHaveBeenCalledExactlyOnceWith(`live-${id}`, 60_000);

    for (let minute = 3; minute < 10; minute += 2) {
      await touchLive({ db, host }, "ada", id, after(minute * 60_000));
    }
    expect(await touchLive({ db, host }, "ada", id, after(590_000))).toEqual(
      after(limits.sessionMs),
    );
    expect(await touchLive({ db, host }, "ada", id, after(600_000))).toBeNull();
  });

  it("extends the sandbox once for parallel heartbeats", async () => {
    const { id } = await open();
    await Promise.all(
      Array.from({ length: 8 }, () => touchLive({ db, host }, "ada", id, after(60_000))),
    );
    expect(host.extend).toHaveBeenCalledOnce();
  });

  it("ends when it is idle", async () => {
    const { id } = await open();
    const late = after(limits.idleMs);
    expect(await touchLive({ db, host }, "ada", id, late)).toBeNull();
    expect((await writePreview({ db, host }, "ada", id, files, late)).kind).toBe("gone");
    expect(host.write).not.toHaveBeenCalled();
  });

  it("takes edits, but not hostile ones", async () => {
    const { id } = await open();
    expect((await writePreview({ db, host }, "ada", id, files, after(1000))).kind).toBe("written");
    expect(host.write).toHaveBeenCalledExactlyOnceWith(`live-${id}`, "react", files);

    expect((await writePreview({ db, host }, "ada", id, hostile, after(2000))).kind).toBe(
      "blocked",
    );
    expect(host.write).toHaveBeenCalledOnce();
    expect(await runOf(id)).toMatchObject({ verdict: "block", threatScore: 100 });
  });

  it("has a limit on edits", async () => {
    const { id } = await open();
    await db.update(liveSandbox).set({ writes: FILE_LIMITS.writes }).where(eq(liveSandbox.id, id));
    expect((await writePreview({ db, host }, "ada", id, files, after(1000))).kind).toBe("too_many");
  });

  it("belongs to one user", async () => {
    const { id } = await open();
    expect(await touchLive({ db, host }, "bob", id, after(1000))).toBeNull();
    expect((await writePreview({ db, host }, "bob", id, files, after(1000))).kind).toBe("gone");
    expect(await stopLive({ db, host }, "bob", id, after(1000))).toBe(false);
    expect(await isLive(id)).toBe(true);
  });

  it("stops once, however often it is asked", async () => {
    const { id } = await open();
    await Promise.all([1, 2, 3].map(() => stopLive({ db, host }, "ada", id, after(1000))));
    expect(host.stop).toHaveBeenCalledOnce();
    expect(await runOf(id)).toMatchObject(usage);
  });
});

describe("settleExpired", () => {
  it("records previews that stopped by themselves", async () => {
    const { id } = await open();
    host.finalUsage.mockResolvedValue(usage);
    expect(await settleExpired({ db, host }, after(limits.idleMs))).toBe(0);
    expect(await settleExpired({ db, host }, after(limits.idleMs + 20_000))).toBe(1);
    expect(host.stop).not.toHaveBeenCalled();
    expect(await runOf(id)).toMatchObject(usage);
  });

  it("assumes the worst when the usage is unknown", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { id } = await open();
    host.finalUsage.mockRejectedValue(new Error("not found"));
    await settleExpired({ db, host }, after(limits.idleMs * 2));
    expect(await runOf(id)).toMatchObject({
      sandboxMs: limits.idleMs,
      cpuMs: limits.cpuSeconds * 1000,
    });
  });
});

describe("preview files", () => {
  it.each(["src/App.tsx", "src/lib/api.ts", "src/styles.css"])("allows %s", (path) => {
    expect(isEditablePath("react", path)).toBe(true);
  });

  it.each([
    "app/page.tsx",
    "app/blog/[slug]/page.tsx",
    "app/(shop)/[...all]/route.ts",
    "app/@modal/page.tsx",
  ])("allows %s in Next.js", (path) => expect(isEditablePath("nextjs", path)).toBe(true));

  it.each([
    "vite.config.js",
    "package.json",
    "src/../vite.config.js",
    "src/..",
    "../etc/passwd.ts",
    "/src/App.tsx",
    "src//App.tsx",
    "src/.env.ts",
    "src/node.sh",
    "app/page.tsx",
    "src/a b.tsx",
    "src/a\n.tsx",
    "src",
  ])("rejects %j", (path) => expect(isEditablePath("react", path)).toBe(false));

  it("limits their number and size", () => {
    const many = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`src/${i}.ts`, ""]));
    expect(previewFiles.safeParse(files).success).toBe(true);
    expect(previewFiles.safeParse({}).success).toBe(false);
    expect(previewFiles.safeParse(many).success).toBe(false);
    expect(previewFiles.safeParse({ "src/a.ts": "é".repeat(140_000) }).success).toBe(false);
  });

  it.each(TEMPLATES)("template $id is valid and not suspicious", ({ id, files: template }) => {
    expect(Object.keys(template).every((path) => isEditablePath(id, path))).toBe(true);
    expect(previewFiles.safeParse(template).success).toBe(true);
    expect(analyzeFiles(template)).toMatchObject({ verdict: "allow", findings: [] });
  });

  it("cannot hide hostile code behind an open comment in another file", () => {
    const analysis = analyzeFiles({ "src/a.css": "/* open", ...hostile });
    expect(analysis.verdict).toBe("block");
    expect(analysis.findings[0]).toMatchObject({ file: "src/App.tsx", line: 1 });
  });
});
