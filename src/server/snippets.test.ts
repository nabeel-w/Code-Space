import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { snippet, user } from "@/db/schema";
import { createTestStore, createTestUser } from "@/db/testing";
import {
  createSnippet,
  deleteSnippet,
  getSnippet,
  listSnippets,
  MAX_SNIPPETS,
  snippetInput,
  type SnippetInput,
  updateSnippet,
} from "./snippets";
import type { Store } from "./store";

const input: SnippetInput = {
  title: "Hello",
  language: "python",
  files: { "main.py": "print('hi')" },
};
let store: Store;

beforeAll(async () => {
  store = await createTestStore();
  await Promise.all(["ada", "bob", "cy", "dee"].map((id) => createTestUser(store.db, id)));
});

describe("snippets", () => {
  it("lets the owner create, read, update and delete", async () => {
    const created = await createSnippet(store, "ada", input);
    expect(created).toMatchObject(input);
    const id = created!.id;

    expect(await updateSnippet(store, "ada", id, { title: "Renamed" })).toMatchObject({
      title: "Renamed",
      files: input.files,
    });
    expect(await listSnippets(store, "ada")).toHaveLength(1);
    expect(await deleteSnippet(store, "ada", id)).toBe(true);
    expect(await getSnippet(store, "ada", id)).toBeNull();
  });

  it("hides a snippet from every other user", async () => {
    const { id } = (await createSnippet(store, "ada", input))!;

    expect(await getSnippet(store, "bob", id)).toBeNull();
    expect(await updateSnippet(store, "bob", id, { files: { "main.py": "stolen" } })).toBeNull();
    expect(await deleteSnippet(store, "bob", id)).toBe(false);
    expect(await listSnippets(store, "bob")).toEqual([]);
    expect(await getSnippet(store, "ada", id)).toMatchObject({ files: input.files });
  });

  it("treats a malformed id as not found", async () => {
    expect(await getSnippet(store, "ada", "not-a-uuid")).toBeNull();
    expect(await deleteSnippet(store, "ada", "' or 1=1 --")).toBe(false);
  });

  it("stops at the snippet limit", async () => {
    await store.db.insert(snippet).values(
      Array.from({ length: MAX_SNIPPETS }, () => ({
        title: "x",
        language: "python" as const,
        content: "x",
        userId: "cy",
      })),
    );
    expect(await createSnippet(store, "cy", input)).toBeNull();
  });

  it("removes snippets with their owner", async () => {
    await createSnippet(store, "dee", input);
    await store.db.delete(user).where(eq(user.id, "dee"));
    expect(await listSnippets(store, "dee")).toEqual([]);
  });

  it("stores no plaintext, and cannot read a row moved to another user", async () => {
    const { id } = (await createSnippet(store, "ada", input))!;
    const [row] = await store.db.select().from(snippet).where(eq(snippet.id, id));
    expect(JSON.stringify(row)).not.toContain("print");
    await store.db.update(snippet).set({ userId: "bob" }).where(eq(snippet.id, id));
    await expect(getSnippet(store, "bob", id)).rejects.toThrow();
  });

  it("checks the files against the language", () => {
    const valid = (language: string, files: Record<string, string>) =>
      snippetInput.safeParse({ title: "x", language, files }).success;
    expect(valid("python", { "main.py": "" })).toBe(true);
    expect(valid("python", { "other.py": "" })).toBe(false);
    expect(valid("python", { "main.py": "", "b.py": "" })).toBe(false);
    expect(valid("python", { "main.py": "x".repeat(64 * 1024 + 1) })).toBe(false);
    expect(valid("react", { "src/App.tsx": "", "src/a.css": "" })).toBe(true);
    expect(valid("react", { "vite.config.js": "" })).toBe(false);
    expect(valid("cobol", { "main.py": "" })).toBe(false);
  });
});
