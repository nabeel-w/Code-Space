import { randomUUID } from "node:crypto";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { snippet } from "@/db/schema";
import { getLanguage, LANGUAGE_IDS, type LanguageId } from "@/lib/languages";
import { TEMPLATE_IDS, type TemplateId } from "@/lib/templates";
import { snippetContext } from "./crypto/vault";
import { LIMITS } from "./engine/limits";
import { isEditablePath, previewFiles } from "./previews/files";
import type { Store } from "./store";

export const MAX_SNIPPETS = 200;

/** A single-file program, or a frontend project made from a template. */
export type SnippetKind = LanguageId | TemplateId;
export type SnippetFiles = Record<string, string>;

const isTemplate = (kind: SnippetKind): kind is TemplateId =>
  TEMPLATE_IDS.some((id) => id === kind);

/** Explains what is wrong with the files, or returns null. */
export function checkFiles(kind: SnippetKind, files: SnippetFiles): string | null {
  const paths = Object.keys(files);
  if (isTemplate(kind)) {
    return paths.every((path) => isEditablePath(kind, path)) ? null : "Unsupported file path";
  }
  const { file } = getLanguage(kind);
  if (paths.length !== 1 || paths[0] !== file) return `Send exactly one file, named ${file}`;
  return Buffer.byteLength(files[file]) <= LIMITS.codeBytes
    ? null
    : `Must be at most ${LIMITS.codeBytes / 1024} KB`;
}

const title = z.string().trim().min(1).max(80);

export const snippetInput = z
  .object({
    title,
    language: z.enum([...LANGUAGE_IDS, ...TEMPLATE_IDS]),
    files: previewFiles,
  })
  .superRefine(({ language, files }, context) => {
    const message = checkFiles(language, files);
    if (message) context.addIssue({ code: "custom", message, path: ["files"] });
  });

/** The language is fixed once a snippet is saved. */
export const snippetPatch = z
  .object({ title, files: previewFiles })
  .partial()
  .refine((patch) => patch.title !== undefined || patch.files !== undefined, {
    message: "Nothing to update",
  });

export type SnippetInput = z.infer<typeof snippetInput>;
export type Snippet = Omit<typeof snippet.$inferSelect, "content"> & { files: SnippetFiles };

// Every query is filtered by the owner. A snippet that belongs to someone else
// looks the same as one that does not exist.
const owned = (userId: string, id: string) => and(eq(snippet.id, id), eq(snippet.userId, userId));
const isId = (id: string) => z.uuid().safeParse(id).success;

const seal = ({ vault }: Store, userId: string, id: string, files: SnippetFiles) =>
  vault.encrypt(JSON.stringify(files), snippetContext(userId, id));

function open({ vault }: Store, { content, ...row }: typeof snippet.$inferSelect): Snippet {
  return { ...row, files: JSON.parse(vault.decrypt(content, snippetContext(row.userId, row.id))) };
}

export async function listSnippets({ db }: Store, userId: string) {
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

export async function getSnippet(store: Store, userId: string, id: string) {
  if (!isId(id)) return null;
  const [row] = await store.db.select().from(snippet).where(owned(userId, id));
  return row ? open(store, row) : null;
}

/** Returns null when the user already has the maximum number of snippets. */
export async function createSnippet(
  store: Store,
  userId: string,
  { files, ...rest }: SnippetInput,
): Promise<Snippet | null> {
  const id = randomUUID();
  const content = seal(store, userId, id, files);
  return store.db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${userId}, 2))`);
    const [{ total }] = await tx
      .select({ total: count() })
      .from(snippet)
      .where(eq(snippet.userId, userId));
    if (total >= MAX_SNIPPETS) return null;
    const [row] = await tx
      .insert(snippet)
      .values({ ...rest, id, userId, content })
      .returning();
    return open(store, row);
  });
}

export async function updateSnippet(
  store: Store,
  userId: string,
  id: string,
  { title, files }: z.infer<typeof snippetPatch>,
): Promise<Snippet | null> {
  if (!isId(id)) return null;
  const [row] = await store.db
    .update(snippet)
    .set({ title, ...(files && { content: seal(store, userId, id, files) }) })
    .where(owned(userId, id))
    .returning();
  return row ? open(store, row) : null;
}

export async function deleteSnippet({ db }: Store, userId: string, id: string): Promise<boolean> {
  if (!isId(id)) return false;
  const rows = await db.delete(snippet).where(owned(userId, id)).returning({ id: snippet.id });
  return rows.length > 0;
}
