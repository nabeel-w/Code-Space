import { and, desc, eq, gt, lt, ne } from "drizzle-orm";
import type { Database } from "@/db";
import { account, run, session, verification } from "@/db/schema";
import { activityStart } from "@/lib/activity";
import type { LiveHost } from "./live/host";
import { stopAllLive } from "./live/sandboxes";

/**
 * Prepares for deleting an account. Everything that belongs to it is removed with the
 * user's row. What its runs cost stays, without the user, because the site's budget needs it.
 */
export async function forgetUser(
  { db, host }: { db: Database; host: LiveHost },
  userId: string,
): Promise<void> {
  await stopAllLive({ db, host }, userId);
  await db.update(run).set({ userId: null, findings: [] }).where(eq(run.userId, userId));
}

/** Deletes what is no longer needed. The privacy policy depends on this. */
export async function purgeOld(db: Database, now = new Date()): Promise<void> {
  await db.delete(session).where(lt(session.expiresAt, now));
  await db.delete(verification).where(lt(verification.expiresAt, now));
  // Older than the activity graph.
  await db.delete(run).where(lt(run.createdAt, activityStart(now)));
}

export async function listSessions(db: Database, userId: string, now = new Date()) {
  // Never select the token: whoever has it is signed in.
  return db
    .select({
      id: session.id,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
    })
    .from(session)
    .where(and(eq(session.userId, userId), gt(session.expiresAt, now)))
    .orderBy(desc(session.updatedAt));
}

export async function endSession(db: Database, userId: string, id: string): Promise<boolean> {
  const ended = await db
    .delete(session)
    .where(and(eq(session.id, id), eq(session.userId, userId)))
    .returning({ id: session.id });
  return ended.length > 0;
}

export async function endOtherSessions(
  db: Database,
  userId: string,
  currentId: string,
): Promise<void> {
  await db.delete(session).where(and(eq(session.userId, userId), ne(session.id, currentId)));
}

/** How a user can sign in: "credential" is a password. */
export async function signInMethods(db: Database, userId: string): Promise<string[]> {
  const rows = await db
    .select({ provider: account.providerId })
    .from(account)
    .where(eq(account.userId, userId));
  return rows.map(({ provider }) => provider);
}
