import { and, count, eq, gte, ne, sql } from "drizzle-orm";
import type { Database } from "@/db";
import { run, type RunKind } from "@/db/schema";
import type { Env } from "@/env";
import { CREDIT_COST } from "@/lib/credits";

/** Share of the monthly budget at which each kind stops, so snippets outlast live sandboxes. */
export const BUDGET_CUTOFF: Record<RunKind, number> = {
  preview: 0.8,
  terminal: 0.8,
  agent: 0.8,
  snippet: 0.95,
};

const GB_PER_VCPU = 2;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export type QuotaConfig = Pick<
  Env,
  | "DAILY_CREDITS"
  | "RUNS_PER_MINUTE"
  | "BUDGET_CPU_HOURS"
  | "BUDGET_MEMORY_GB_HOURS"
  | "BUDGET_SANDBOXES"
  | "AGENT_DAILY_USES"
  | "AGENT_MONTHLY_USES"
>;

export type Denial =
  | { reason: "rate"; retryAfter: number }
  | { reason: "credits"; retryAfter: number; needed: number; left: number }
  | { reason: "budget" }
  | { reason: "agent-uses"; retryAfter: number; limit: number }
  | { reason: "agent-budget" };

export const startOfDay = (now: Date) => new Date(Math.floor(now.getTime() / DAY) * DAY);
export const nextReset = (now: Date) => new Date(startOfDay(now).getTime() + DAY);

const sum = (column: unknown) => sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number);

export async function creditsUsed(db: Database, userId: string, now: Date): Promise<number> {
  const [row] = await db
    .select({ used: sum(run.credits) })
    .from(run)
    .where(and(eq(run.userId, userId), gte(run.createdAt, startOfDay(now))));
  return row.used;
}

/** Uses of the agent since a time, by one user or by everyone. Failed ones do not count. */
export async function agentUses(db: Database, since: Date, userId?: string): Promise<number> {
  const [row] = await db
    .select({ uses: count() })
    .from(run)
    .where(
      and(
        eq(run.kind, "agent"),
        ne(run.status, "engine_error"),
        gte(run.createdAt, since),
        userId === undefined ? undefined : eq(run.userId, userId),
      ),
    );
  return row.uses;
}

/**
 * How much of the site-wide allowance has gone in the last 30 days, from 0 to 1
 * and up. Uses whichever of CPU, memory or sandbox count is closest to running out.
 */
export async function budgetUsed(db: Database, config: QuotaConfig, now: Date): Promise<number> {
  const [row] = await db
    .select({
      sandboxes: sql<number>`count(*)`.mapWith(Number),
      cpuMs: sum(run.cpuMs),
      vcpuMs: sum(sql`${run.sandboxMs}::bigint * ${run.vcpus}`),
    })
    .from(run)
    .where(and(gte(run.createdAt, new Date(now.getTime() - 30 * DAY)), ne(run.status, "blocked")));
  const hours = (ms: number) => ms / 3_600_000;
  return Math.max(
    row.sandboxes / config.BUDGET_SANDBOXES,
    hours(row.cpuMs) / config.BUDGET_CPU_HOURS,
    (hours(row.vcpuMs) * GB_PER_VCPU) / config.BUDGET_MEMORY_GB_HOURS,
  );
}

type NewRun = Omit<typeof run.$inferInsert, "userId" | "credits" | "createdAt">;

/**
 * Checks every limit and records the run in one transaction. The lock is held
 * per user, so parallel requests cannot all pass the check before any is counted.
 */
export async function reserveRun(
  db: Database,
  config: QuotaConfig,
  userId: string,
  values: NewRun & { kind: RunKind },
  now = new Date(),
): Promise<{ id: string } | Denial> {
  // Blocked code never uses a sandbox, so it is free. It still counts towards the rate limit.
  const cost = values.status === "blocked" ? 0 : CREDIT_COST[values.kind];

  if (
    values.status !== "blocked" &&
    (await budgetUsed(db, config, now)) >= BUDGET_CUTOFF[values.kind]
  ) {
    return { reason: "budget" };
  }
  if (values.kind === "agent") {
    const uses = await agentUses(db, new Date(now.getTime() - 30 * DAY));
    if (uses >= config.AGENT_MONTHLY_USES) return { reason: "agent-budget" };
  }

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 0))`);

    const recent = await tx
      .select({ createdAt: run.createdAt })
      .from(run)
      .where(and(eq(run.userId, userId), gte(run.createdAt, new Date(now.getTime() - MINUTE))))
      .orderBy(run.createdAt);
    if (recent.length >= config.RUNS_PER_MINUTE) {
      const oldest = recent[recent.length - config.RUNS_PER_MINUTE].createdAt.getTime();
      return {
        reason: "rate",
        retryAfter: Math.max(1, Math.ceil((oldest + MINUTE - now.getTime()) / 1000)),
      };
    }

    const retryAfter = Math.ceil((nextReset(now).getTime() - now.getTime()) / 1000);
    if (values.kind === "agent") {
      const limit = config.AGENT_DAILY_USES;
      if ((await agentUses(tx, startOfDay(now), userId)) >= limit) {
        return { reason: "agent-uses", retryAfter, limit };
      }
    }

    const left = config.DAILY_CREDITS - (await creditsUsed(tx, userId, now));
    if (cost > left) {
      return { reason: "credits", retryAfter, needed: cost, left: Math.max(0, left) };
    }

    const [row] = await tx
      .insert(run)
      .values({ ...values, userId, credits: cost, createdAt: now })
      .returning({ id: run.id });
    return row;
  });
}
