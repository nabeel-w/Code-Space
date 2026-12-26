import { and, asc, count, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { variable } from "@/db/schema";
import { variableContext } from "./crypto/vault";
import type { Store } from "./store";

export const MAX_VARIABLES = 50;
export const MAX_VALUE_BYTES = 4 * 1024;

// These decide how the sandbox finds and starts programs, so changing one would
// break the user's own runs in confusing ways.
const RESERVED = new Set([
  ...["PATH", "HOME", "TMPDIR", "SHELL", "USER", "LOGNAME", "LANG", "TERM", "PWD", "IFS"],
  ...["ENV", "BASH_ENV", "NODE_OPTIONS", "GOROOT", "GOCACHE", "NEXT_TELEMETRY_DISABLED"],
]);

export const variableName = z
  .string()
  .regex(
    /^[A-Za-z_][A-Za-z0-9_]{0,63}$/,
    "Use up to 64 letters, digits and underscores, and do not start with a digit",
  )
  .refine((name) => !RESERVED.has(name.toUpperCase()) && !/^(?:LD|DYLD)_/i.test(name), {
    message: "The sandbox uses this name itself",
  });

export const variableInput = z.object({
  value: z
    .string()
    .refine((value) => Buffer.byteLength(value) <= MAX_VALUE_BYTES, "Must be at most 4 KB")
    .refine((value) => !value.includes("\0"), "Must not contain null characters"),
});

const owned = (userId: string, name: string) =>
  and(eq(variable.userId, userId), eq(variable.name, name));

/** Names only. Saved values are never sent back to the browser. */
export const listVariables = ({ db }: Pick<Store, "db">, userId: string) =>
  db
    .select({ name: variable.name, updatedAt: variable.updatedAt })
    .from(variable)
    .where(eq(variable.userId, userId))
    .orderBy(asc(variable.name));

/** Adds or replaces a variable. Returns false when the user already has the maximum. */
export async function setVariable(
  { db, vault }: Store,
  userId: string,
  name: string,
  value: string,
): Promise<boolean> {
  const sealed = vault.encrypt(value, variableContext(userId, name));
  return db.transaction(async (tx) => {
    // One change at a time per user, so parallel requests cannot pass the limit.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 1))`);
    const [{ others }] = await tx
      .select({ others: count() })
      .from(variable)
      .where(and(eq(variable.userId, userId), ne(variable.name, name)));
    if (others >= MAX_VARIABLES) return false;
    await tx
      .insert(variable)
      .values({ userId, name, value: sealed })
      .onConflictDoUpdate({
        target: [variable.userId, variable.name],
        set: { value: sealed, updatedAt: new Date() },
      });
    return true;
  });
}

export async function deleteVariable({ db }: Store, userId: string, name: string) {
  const rows = await db.delete(variable).where(owned(userId, name)).returning();
  return rows.length > 0;
}

/** Decrypted values, for the user's own sandboxes only. */
export async function variablesFor(
  { db, vault }: Store,
  userId: string,
): Promise<Record<string, string>> {
  const rows = await db.select().from(variable).where(eq(variable.userId, userId));
  return Object.fromEntries(
    rows.map(({ name, value }) => [name, vault.decrypt(value, variableContext(userId, name))]),
  );
}
