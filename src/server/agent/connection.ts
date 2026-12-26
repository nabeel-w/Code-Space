import { randomUUID } from "node:crypto";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import type { Database } from "@/db";
import { agentConnection as connection } from "@/db/schema";
import { agentContext } from "../crypto/vault";
import type { Store } from "../store";
import { LOCK_MS, PAUSE_MS } from "./limits";
import type { AgentProblem } from "./model";

export const CONNECTION_ID = "codex";

/** Why the agent cannot be used right now. */
export type Unavailable = "off" | "expired" | "limit" | "busy";
export type Lock = { by: string; credentials: string };

type State = Pick<typeof connection.$inferSelect, "enabled" | "expired" | "pausedUntil">;

function problemOf(state: State | undefined, now: Date): Exclude<Unavailable, "busy"> | null {
  if (!state?.enabled) return "off";
  if (state.expired) return "expired";
  return state.pausedUntil && state.pausedUntil > now ? "limit" : null;
}

const mine = (lock: Lock) =>
  and(eq(connection.id, CONNECTION_ID), eq(connection.lockedBy, lock.by));

/** Whether to show the agent at all. */
export async function isConnected(db: Database): Promise<boolean> {
  const [row] = await db
    .select({ enabled: connection.enabled })
    .from(connection)
    .where(eq(connection.id, CONNECTION_ID));
  return row?.enabled ?? false;
}

/**
 * Takes the credentials for one job. Two jobs must never use them at once: whichever
 * renews them first makes the other's copy useless.
 */
export async function lockConnection(
  { db, vault }: Store,
  now = new Date(),
): Promise<Lock | Unavailable> {
  const [state] = await db.select().from(connection).where(eq(connection.id, CONNECTION_ID));
  const problem = problemOf(state, now);
  if (problem) return problem;

  const by = randomUUID();
  const [row] = await db
    .update(connection)
    .set({ lockedBy: by, lockedUntil: new Date(now.getTime() + LOCK_MS) })
    .where(
      and(
        eq(connection.id, CONNECTION_ID),
        eq(connection.enabled, true),
        eq(connection.expired, false),
        or(isNull(connection.lockedUntil), lt(connection.lockedUntil, now)),
      ),
    )
    .returning({ credentials: connection.credentials });
  if (!row) return "busy";
  return { by, credentials: vault.decrypt(row.credentials, agentContext(CONNECTION_ID)) };
}

/** Keeps renewed credentials. Does nothing if the owner has connected again in the meantime. */
export async function saveCredentials(
  { db, vault }: Store,
  lock: Lock,
  credentials: string,
): Promise<void> {
  if (credentials === lock.credentials) return;
  await db
    .update(connection)
    .set({
      credentials: vault.encrypt(credentials, agentContext(CONNECTION_ID)),
      updatedAt: new Date(),
    })
    .where(mine(lock));
  lock.credentials = credentials;
}

export async function unlockConnection(
  db: Database,
  lock: Lock,
  problem: AgentProblem | null,
  now = new Date(),
): Promise<void> {
  await db
    .update(connection)
    .set({
      lockedBy: null,
      lockedUntil: null,
      ...(problem === "expired" && { expired: true }),
      ...(problem === "limit" && { pausedUntil: new Date(now.getTime() + PAUSE_MS) }),
    })
    .where(mine(lock));
}
