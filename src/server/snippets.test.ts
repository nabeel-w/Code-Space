import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import { snippet, user } from "@/db/schema";
import { createTestDatabase, createTestUser } from "@/db/testing";
import {
  createSnippet,
  deleteSnippet,
  getSnippet,
  listSnippets,
  MAX_SNIPPETS,
  updateSnippet,
} from "./snippets";

const input = { title: "Hello", language: "python", code: "print('hi')" };
let db: Database;

beforeAll(async () => {
  db = await createTestDatabase();
  await Promise.all(["ada", "bob", "cy", "dee"].map((id) => createTestUser(db, id)));
});

describe("snippets", () => {
  it("lets the owner create, read, update and delete", async () => {
    const created = await createSnippet(db, "ada", input);
    expect(created).toMatchObject(input);
    const id = created!.id;

    expect(await updateSnippet(db, "ada", id, { title: "Renamed" })).toMatchObject({
      title: "Renamed",
      code: input.code,
    });
    expect(await listSnippets(db, "ada")).toHaveLength(1);
    expect(await deleteSnippet(db, "ada", id)).toBe(true);
    expect(await getSnippet(db, "ada", id)).toBeNull();
  });

  it("hides a snippet from every other user", async () => {
    const { id } = (await createSnippet(db, "ada", input))!;

    expect(await getSnippet(db, "bob", id)).toBeNull();
    expect(await updateSnippet(db, "bob", id, { code: "stolen" })).toBeNull();
    expect(await deleteSnippet(db, "bob", id)).toBe(false);
    expect(await listSnippets(db, "bob")).toEqual([]);
    expect(await getSnippet(db, "ada", id)).toMatchObject({ code: input.code });
  });

  it("treats a malformed id as not found", async () => {
    expect(await getSnippet(db, "ada", "not-a-uuid")).toBeNull();
    expect(await deleteSnippet(db, "ada", "' or 1=1 --")).toBe(false);
  });

  it("stops at the snippet limit", async () => {
    await db
      .insert(snippet)
      .values(Array.from({ length: MAX_SNIPPETS }, () => ({ ...input, userId: "cy" })));
    expect(await createSnippet(db, "cy", input)).toBeNull();
  });

  it("removes snippets with their owner", async () => {
    await createSnippet(db, "dee", input);
    await db.delete(user).where(eq(user.id, "dee"));
    expect(await listSnippets(db, "dee")).toEqual([]);
  });
});
