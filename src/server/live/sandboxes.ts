import { and, eq, isNotNull, isNull, lt, sql } from "drizzle-orm";
import type { Database } from "@/db";
import { liveSandbox, run, type LiveKind } from "@/db/schema";
import type { TemplateId } from "@/lib/templates";
import { EngineError } from "../engine/types";
import { reserveRun, type Denial, type QuotaConfig } from "../quota";
import { analyzeFiles, type Analysis, type Finding } from "../threats/analyze";
import type { Launch, LiveHost, ProjectFiles } from "./host";
import { FILE_LIMITS, LIVE_LIMITS, nextExpiry } from "./limits";

type Dependencies = { db: Database; host: LiveHost };
type Row = typeof liveSandbox.$inferSelect;

/** Extending the sandbox is an API call, so small gains are not worth one. */
const MIN_EXTENSION_MS = 20_000;

/** What the browser needs to show the sandbox. */
export type Live = { id: string; url: string; expiresAt: Date; endsAt: Date };

export type StartOutcome =
  | { kind: "blocked"; findings: Finding[] }
  | { kind: "denied"; denial: Denial }
  | { kind: "unavailable" }
  /** The user started another one before this was ready. */
  | { kind: "replaced" }
  | { kind: "started"; live: Live; findings: Finding[] };

export type WriteOutcome =
  | { kind: "blocked"; findings: Finding[] }
  | { kind: "gone" }
  | { kind: "too_many" }
  | { kind: "unavailable" }
  | { kind: "written"; expiresAt: Date; findings: Finding[] };

const sandboxName = (id: string) => `live-${id}`;
const endOf = ({ kind, startedAt }: Row) =>
  new Date(startedAt.getTime() + LIVE_LIMITS[kind].sessionMs);

/** Takes responsibility for stopping a sandbox. Only one caller gets the row back. */
async function claim(db: Database, id: string, now: Date): Promise<Row | undefined> {
  const [row] = await db
    .update(liveSandbox)
    .set({ stoppedAt: now })
    .where(and(eq(liveSandbox.id, id), isNull(liveSandbox.stoppedAt)))
    .returning();
  return row;
}

/** Stops a claimed sandbox and records what it used. */
async function shutDown({ db, host }: Dependencies, row: Row, now: Date): Promise<void> {
  const name = sandboxName(row.id);
  let usage;
  try {
    usage = (await host.finalUsage(name)) ?? (await host.stop(name));
  } catch (error) {
    console.error(`Could not read the usage of ${name}`, error);
    // Count the most it can have used, so the site budget is never underestimated.
    const end = Math.min(now.getTime(), row.expiresAt.getTime());
    const sandboxMs = Math.max(0, end - row.startedAt.getTime());
    const { vcpus, cpuSeconds } = LIVE_LIMITS[row.kind];
    const cpuMs = Math.min(sandboxMs * vcpus, cpuSeconds * 1000);
    usage = { sandboxMs, cpuMs, networkBytes: 0 };
  }
  await db.update(run).set(usage).where(eq(run.id, row.id));
}

const NOTHING_TO_CHECK: Analysis = { verdict: "allow", score: 0, findings: [] };

/**
 * Checks, records and starts a live sandbox. It replaces the user's previous one
 * of the same kind. `prepare` gets the new id and returns what to run.
 */
export async function startLive<Kind extends LiveKind>(
  { db, host, quota }: Dependencies & { quota: QuotaConfig },
  userId: string,
  kind: Kind,
  prepare: (id: string) => Extract<Launch, { kind: Kind }>,
  { template, files }: { template?: TemplateId; files?: ProjectFiles } = {},
  now = new Date(),
): Promise<StartOutcome> {
  // Commands typed into a terminal cannot be checked. Its sandbox has to hold on its own.
  const { verdict, score, findings } = files ? analyzeFiles(files) : NOTHING_TO_CHECK;
  const reserved = await reserveRun(
    db,
    quota,
    userId,
    {
      kind,
      language: template ?? kind,
      status: verdict === "block" ? "blocked" : "running",
      verdict,
      threatScore: score,
      findings,
      vcpus: LIVE_LIMITS[kind].vcpus,
    },
    now,
  );
  if ("reason" in reserved) return { kind: "denied", denial: reserved };
  if (verdict === "block") return { kind: "blocked", findings };
  const { id } = reserved;

  const { previous, own } = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);
    const previous = await tx
      .update(liveSandbox)
      .set({ stoppedAt: now })
      .where(
        and(
          eq(liveSandbox.userId, userId),
          eq(liveSandbox.kind, kind),
          isNull(liveSandbox.stoppedAt),
        ),
      )
      .returning();
    const expiresAt = nextExpiry(kind, now, now);
    const [own] = await tx
      .insert(liveSandbox)
      .values({ id, userId, kind, template, startedAt: now, expiresAt })
      .returning();
    return { previous, own };
  });

  const [started] = await Promise.allSettled([
    host.start(sandboxName(id), prepare(id), LIVE_LIMITS[kind].idleMs),
    // One that is still starting has no sandbox to stop yet. It cleans up after itself below.
    ...previous.filter((row) => row.url).map((row) => shutDown({ db, host }, row, now)),
  ]);

  if (started.status === "rejected") {
    await claim(db, id, now);
    // Not the user's fault, so give the credits back.
    await db.update(run).set({ status: "engine_error", credits: 0 }).where(eq(run.id, id));
    if (!(started.reason instanceof EngineError)) throw started.reason;
    console.error(started.reason);
    return { kind: "unavailable" };
  }

  await db.update(run).set({ status: "success" }).where(eq(run.id, id));
  const [row] = await db
    .update(liveSandbox)
    .set({ url: started.value })
    .where(and(eq(liveSandbox.id, id), isNull(liveSandbox.stoppedAt)))
    .returning();
  if (!row) {
    await shutDown({ db, host }, own, new Date());
    return { kind: "replaced" };
  }
  return {
    kind: "started",
    live: { id, url: started.value, expiresAt: row.expiresAt, endsAt: endOf(row) },
    findings,
  };
}

const findLive = async (db: Database, userId: string, id: string, now: Date) => {
  const [row] = await db
    .select()
    .from(liveSandbox)
    .where(
      and(
        eq(liveSandbox.id, id),
        eq(liveSandbox.userId, userId),
        isNull(liveSandbox.stoppedAt),
        isNotNull(liveSandbox.url),
      ),
    );
  return row && row.expiresAt > now ? row : undefined;
};

async function extend({ db, host }: Dependencies, row: Row, now: Date): Promise<Date> {
  const expiresAt = nextExpiry(row.kind, row.startedAt, now);
  const byMs = expiresAt.getTime() - row.expiresAt.getTime();
  if (byMs < MIN_EXTENSION_MS) return row.expiresAt;

  // Matching the old value lets only one of several parallel requests extend the sandbox.
  const updated = await db
    .update(liveSandbox)
    .set({ expiresAt })
    .where(and(eq(liveSandbox.id, row.id), eq(liveSandbox.expiresAt, row.expiresAt)))
    .returning({ id: liveSandbox.id });
  if (updated.length) await host.extend(sandboxName(row.id), byMs);
  return expiresAt;
}

/** Keeps a sandbox alive while its page is open. Returns null once it has ended. */
export async function touchLive(
  dependencies: Dependencies,
  userId: string,
  id: string,
  now = new Date(),
): Promise<Date | null> {
  const row = await findLive(dependencies.db, userId, id, now);
  return row ? extend(dependencies, row, now) : null;
}

/** Sends edited files to a running preview. The dev server reloads them. */
export async function writePreview(
  dependencies: Dependencies,
  userId: string,
  id: string,
  files: ProjectFiles,
  now = new Date(),
): Promise<WriteOutcome> {
  const { db, host } = dependencies;
  const row = await findLive(db, userId, id, now);
  if (!row?.template) return { kind: "gone" };

  const [counted] = await db
    .update(liveSandbox)
    .set({ writes: sql`${liveSandbox.writes} + 1` })
    .where(and(eq(liveSandbox.id, id), lt(liveSandbox.writes, FILE_LIMITS.writes)))
    .returning({ id: liveSandbox.id });
  if (!counted) return { kind: "too_many" };

  const { verdict, score, findings } = analyzeFiles(files);
  if (verdict !== "allow") {
    // Keep the worst thing that was tried on the run's record.
    await db
      .update(run)
      .set({ verdict, threatScore: score, findings })
      .where(and(eq(run.id, id), lt(run.threatScore, score)));
  }
  if (verdict === "block") return { kind: "blocked", findings };

  try {
    await host.write(sandboxName(id), row.template, files);
    return { kind: "written", expiresAt: await extend(dependencies, row, now), findings };
  } catch (error) {
    console.error(`Could not write to ${sandboxName(id)}`, error);
    return { kind: "unavailable" };
  }
}

export async function stopLive(
  dependencies: Dependencies,
  userId: string,
  id: string,
  now = new Date(),
): Promise<boolean> {
  const { db } = dependencies;
  const [owned] = await db
    .select({ url: liveSandbox.url })
    .from(liveSandbox)
    .where(and(eq(liveSandbox.id, id), eq(liveSandbox.userId, userId)));
  if (!owned) return false;
  const row = await claim(db, id, now);
  // Without a URL it is still starting, and stops itself when it sees the claim.
  if (row?.url) await shutDown(dependencies, row, now);
  return true;
}

/** Stops everything a user has running. */
export async function stopAllLive(dependencies: Dependencies, userId: string): Promise<void> {
  const rows = await dependencies.db
    .select({ id: liveSandbox.id })
    .from(liveSandbox)
    .where(and(eq(liveSandbox.userId, userId), isNull(liveSandbox.stoppedAt)));
  await Promise.all(rows.map(({ id }) => stopLive(dependencies, userId, id)));
}

/**
 * Records the usage of sandboxes that stopped by themselves. They are
 * already gone, so this only keeps the books right. Safe to call at any time.
 */
export async function settleExpired(
  dependencies: Dependencies,
  now = new Date(),
  limit = 5,
): Promise<number> {
  const { db } = dependencies;
  // A few seconds late, so that the provider has finished stopping them.
  const before = new Date(now.getTime() - 15_000);
  const expired = await db
    .select({ id: liveSandbox.id })
    .from(liveSandbox)
    .where(and(isNull(liveSandbox.stoppedAt), lt(liveSandbox.expiresAt, before)))
    .limit(limit);
  const settled = await Promise.all(
    expired.map(async ({ id }) => {
      const row = await claim(db, id, now);
      if (row) await shutDown(dependencies, row, now);
      return row;
    }),
  );
  return settled.filter(Boolean).length;
}

/** Whether a user's sandbox of this kind is still running. */
export async function isLive(
  db: Database,
  userId: string,
  id: string,
  kind: LiveKind,
  now = new Date(),
): Promise<boolean> {
  return (await findLive(db, userId, id, now))?.kind === kind;
}
