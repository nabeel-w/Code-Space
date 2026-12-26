import { and, count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db";
import { snippet, type Snippet } from "@/db/schema";

export const MAX_SNIPPETS = 200;

export const snippetInput = z.object({
  title: z.string().trim().min(1).max(80),
  language: z.string().regex(/^[a-z0-9-]{1,32}$/),
  code: z
    .string()
    .min(1)
    .max(64 * 1024),
});
export const snippetPatch = snippetInput
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, {
    message: "Nothing to update",
  });

export type SnippetInput = z.infer<typeof snippetInput>;

// Every query is filtered by the owner. A snippet that belongs to someone else
// looks the same as one that does not exist.
const owned = (userId: string, id: string) => and(eq(snippet.id, id), eq(snippet.userId, userId));
const isId = (id: string) => z.uuid().safeParse(id).success;

export async function listSnippets(db: Database, userId: string) {
  return db
    .select({
      id: snippet.id,
      title: snippet.title,
      language: snippet.language,
      updatedAt: snippet.updatedAt,
    })
    .from(snippet)
    .where(eq(snippet.userId, userId))
    .orderBy(desc(snippet.updatedAt))
    .limit(MAX_SNIPPETS);
}

export async function getSnippet(
  db: Database,
  userId: string,
  id: string,
): Promise<Snippet | null> {
  if (!isId(id)) return null;
  const [row] = await db.select().from(snippet).where(owned(userId, id));
  return row ?? null;
}

/** Returns null when the user already has the maximum number of snippets. */
export async function createSnippet(
  db: Database,
  userId: string,
  input: SnippetInput,
): Promise<Snippet | null> {
  const [{ total }] = await db
    .select({ total: count() })
    .from(snippet)
    .where(eq(snippet.userId, userId));
  if (total >= MAX_SNIPPETS) return null;
  const [row] = await db
    .insert(snippet)
    .values({ ...input, userId })
    .returning();
  return row;
}

export async function updateSnippet(
  db: Database,
  userId: string,
  id: string,
  patch: Partial<SnippetInput>,
): Promise<Snippet | null> {
  if (!isId(id)) return null;
  const [row] = await db.update(snippet).set(patch).where(owned(userId, id)).returning();
  return row ?? null;
}

export async function deleteSnippet(db: Database, userId: string, id: string): Promise<boolean> {
  if (!isId(id)) return false;
  const rows = await db.delete(snippet).where(owned(userId, id)).returning({ id: snippet.id });
  return rows.length > 0;
}
