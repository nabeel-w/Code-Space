import { and, eq, isNotNull, isNull, lt, sql } from "drizzle-orm";
import type { Database } from "@/db";
import { preview, run } from "@/db/schema";
import type { TemplateId } from "@/lib/templates";
import { EngineError } from "../engine/types";
import { reserveRun, type Denial, type QuotaConfig } from "../quota";
import { analyzeFiles, type Finding } from "../threats/analyze";
import type { PreviewFiles, PreviewHost } from "./host";
import { nextExpiry, PREVIEW_LIMITS } from "./limits";

type Dependencies = { db: Database; host: PreviewHost };
type Row = typeof preview.$inferSelect;

/** Extending the sandbox is an API call, so small gains are not worth one. */
const MIN_EXTENSION_MS = 20_000;

export type LivePreview = { id: string; url: string; expiresAt: Date; endsAt: Date };

export type StartOutcome =
  | { kind: "blocked"; findings: Finding[] }
  | { kind: "denied"; denial: Denial }
  | { kind: "unavailable" }
  /** The user started another preview before this one was ready. */
  | { kind: "replaced" }
  | { kind: "started"; preview: LivePreview; findings: Finding[] };

export type WriteOutcome =
  | { kind: "blocked"; findings: Finding[] }
  | { kind: "gone" }
  | { kind: "too_many" }
  | { kind: "unavailable" }
  | { kind: "written"; expiresAt: Date; findings: Finding[] };

const sandboxName = (id: string) => `preview-${id}`;
const endOf = (startedAt: Date) => new Date(startedAt.getTime() + PREVIEW_LIMITS.sessionMs);

/** Takes responsibility for stopping a preview. Only one caller gets the row back. */
async function claim(db: Database, id: string, now: Date): Promise<Row | undefined> {
  const [row] = await db
    .update(preview)
    .set({ stoppedAt: now })
    .where(and(eq(preview.id, id), isNull(preview.stoppedAt)))
    .returning();
  return row;
}

/** Stops a claimed preview's sandbox and records what it used. */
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
    usage = { sandboxMs, cpuMs: sandboxMs * PREVIEW_LIMITS.vcpus, networkBytes: 0 };
  }
  await db.update(run).set(usage).where(eq(run.id, row.id));
}

/** Checks, records and starts a preview. It replaces the user's previous one. */
export async function startPreview(
  { db, host, quota }: Dependencies & { quota: QuotaConfig },
  userId: string,
  template: TemplateId,
  { files, env = {} }: { files: PreviewFiles; env?: Record<string, string> },
  now = new Date(),
): Promise<StartOutcome> {
  const { verdict, score, findings } = analyzeFiles(files);
  const reserved = await reserveRun(
    db,
    quota,
    userId,
    {
      kind: "preview",
      language: template,
      status: verdict === "block" ? "blocked" : "running",
      verdict,
      threatScore: score,
      findings,
      vcpus: PREVIEW_LIMITS.vcpus,
    },
    now,
  );
  if ("reason" in reserved) return { kind: "denied", denial: reserved };
  if (verdict === "block") return { kind: "blocked", findings };
  const { id } = reserved;

  const previous = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);
    const rows = await tx
      .update(preview)
      .set({ stoppedAt: now })
      .where(and(eq(preview.userId, userId), isNull(preview.stoppedAt)))
      .returning();
    const expiresAt = nextExpiry(now, now);
    await tx.insert(preview).values({ id, userId, template, startedAt: now, expiresAt });
    return rows;
  });

  const [started] = await Promise.allSettled([
    host.start(sandboxName(id), template, files, env, PREVIEW_LIMITS.idleMs),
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
    .update(preview)
    .set({ url: started.value })
    .where(and(eq(preview.id, id), isNull(preview.stoppedAt)))
    .returning();
  if (!row) {
    const [replaced] = await db.select().from(preview).where(eq(preview.id, id));
    if (replaced) await shutDown({ db, host }, replaced, new Date());
    return { kind: "replaced" };
  }
  return {
    kind: "started",
    preview: { id, url: started.value, expiresAt: row.expiresAt, endsAt: endOf(row.startedAt) },
    findings,
  };
}

const findLive = async (db: Database, userId: string, id: string, now: Date) => {
  const [row] = await db
    .select()
    .from(preview)
    .where(
      and(
        eq(preview.id, id),
        eq(preview.userId, userId),
        isNull(preview.stoppedAt),
        isNotNull(preview.url),
      ),
    );
  return row && row.expiresAt > now ? row : undefined;
};

async function extend({ db, host }: Dependencies, row: Row, now: Date): Promise<Date> {
  const expiresAt = nextExpiry(row.startedAt, now);
  const byMs = expiresAt.getTime() - row.expiresAt.getTime();
  if (byMs < MIN_EXTENSION_MS) return row.expiresAt;

  // Matching the old value lets only one of several parallel requests extend the sandbox.
  const updated = await db
    .update(preview)
    .set({ expiresAt })
    .where(and(eq(preview.id, row.id), eq(preview.expiresAt, row.expiresAt)))
    .returning({ id: preview.id });
  if (updated.length) await host.extend(sandboxName(row.id), byMs);
  return expiresAt;
}

/** Keeps a preview alive while its page is open. Returns null once it has ended. */
export async function touchPreview(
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
  files: PreviewFiles,
  now = new Date(),
): Promise<WriteOutcome> {
  const { db, host } = dependencies;
  const row = await findLive(db, userId, id, now);
  if (!row) return { kind: "gone" };

  const [counted] = await db
    .update(preview)
    .set({ writes: sql`${preview.writes} + 1` })
    .where(and(eq(preview.id, id), lt(preview.writes, PREVIEW_LIMITS.writes)))
    .returning({ id: preview.id });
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
    console.error(`Could not write to preview ${id}`, error);
    return { kind: "unavailable" };
  }
}

export async function stopPreview(
  dependencies: Dependencies,
  userId: string,
  id: string,
  now = new Date(),
): Promise<boolean> {
  const { db } = dependencies;
  const [owned] = await db
    .select({ url: preview.url })
    .from(preview)
    .where(and(eq(preview.id, id), eq(preview.userId, userId)));
  if (!owned) return false;
  const row = await claim(db, id, now);
  // Without a URL it is still starting, and stops itself when it sees the claim.
  if (row?.url) await shutDown(dependencies, row, now);
  return true;
}

/**
 * Records the usage of previews that stopped by themselves. Their sandboxes are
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
    .select({ id: preview.id })
    .from(preview)
    .where(and(isNull(preview.stoppedAt), lt(preview.expiresAt, before)))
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
