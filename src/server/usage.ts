import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import type { Database } from "@/db";
import { run } from "@/db/schema";
import { creditsUsed, nextReset, startOfDay } from "./quota";

export const USAGE_DAYS = 14;
const DAY = 24 * 60 * 60 * 1000;

export type Usage = Awaited<ReturnType<typeof getUsage>>;

/** Everything the usage page shows, for one user. */
export async function getUsage(
  db: Database,
  userId: string,
  dailyCredits: number,
  now = new Date(),
) {
  const since = new Date(startOfDay(now).getTime() - (USAGE_DAYS - 1) * DAY);
  const mine = and(eq(run.userId, userId), gte(run.createdAt, since));
  const day = sql<string>`to_char(${run.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`;
  const when = (condition: ReturnType<typeof sql>) =>
    sql<number>`count(*) filter (where ${condition})`.mapWith(Number);

  const [used, days, languages, [totals], recent] = await Promise.all([
    creditsUsed(db, userId, now),
    db
      .select({
        date: day,
        succeeded: when(sql`${run.status} = 'success'`),
        blocked: when(sql`${run.status} = 'blocked'`),
        failed: when(sql`${run.status} not in ('success', 'blocked', 'running')`),
      })
      .from(run)
      .where(mine)
      .groupBy(day),
    db
      .select({ language: run.language, runs: count() })
      .from(run)
      .where(mine)
      .groupBy(run.language)
      .orderBy(desc(count()), run.language),
    db
      .select({
        runs: count(),
        cpuMs: sql<number>`coalesce(sum(${run.cpuMs}), 0)`.mapWith(Number),
      })
      .from(run)
      .where(mine),
    db
      .select({
        id: run.id,
        kind: run.kind,
        language: run.language,
        status: run.status,
        verdict: run.verdict,
        durationMs: run.durationMs,
        sandboxMs: run.sandboxMs,
        createdAt: run.createdAt,
      })
      .from(run)
      .where(eq(run.userId, userId))
      .orderBy(desc(run.createdAt))
      .limit(10),
  ]);

  const byDate = new Map(days.map((entry) => [entry.date, entry]));
  const daily = Array.from({ length: USAGE_DAYS }, (_, index) => {
    const date = new Date(since.getTime() + index * DAY).toISOString().slice(0, 10);
    return byDate.get(date) ?? { date, succeeded: 0, failed: 0, blocked: 0 };
  });
  const total = (key: "succeeded" | "failed") =>
    daily.reduce((result, entry) => result + entry[key], 0);
  const finished = total("succeeded") + total("failed");

  return {
    credits: {
      limit: dailyCredits,
      left: Math.max(0, dailyCredits - used),
      resetsAt: nextReset(now).toISOString(),
    },
    totals: { ...totals, successRate: finished ? total("succeeded") / finished : null },
    daily,
    languages,
    recent,
  };
}
