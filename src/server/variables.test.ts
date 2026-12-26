import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { variable } from "@/db/schema";
import { createTestStore, createTestUser } from "@/db/testing";
import type { Store } from "./store";
import {
  deleteVariable,
  listVariables,
  MAX_VARIABLES,
  setVariable,
  variableInput,
  variableName,
  variablesFor,
} from "./variables";

let store: Store;

beforeAll(async () => {
  store = await createTestStore();
  await Promise.all(["ada", "bob", "cy"].map((id) => createTestUser(store.db, id)));
});

describe("variables", () => {
  it("adds, replaces and deletes", async () => {
    await setVariable(store, "ada", "API_KEY", "one");
    await setVariable(store, "ada", "API_KEY", "two");
    expect(await variablesFor(store, "ada")).toEqual({ API_KEY: "two" });
    expect(await variablesFor(store, "bob")).toEqual({});
    expect(await deleteVariable(store, "bob", "API_KEY")).toBe(false);
    expect(await deleteVariable(store, "ada", "API_KEY")).toBe(true);
    expect(await variablesFor(store, "ada")).toEqual({});
  });

  it("stores no plaintext and never lists values", async () => {
    await setVariable(store, "ada", "TOKEN", "plain-secret");
    const rows = await store.db.select().from(variable);
    expect(JSON.stringify(rows)).not.toContain("plain-secret");
    const [listed] = await listVariables(store, "ada");
    expect(Object.keys(listed)).toEqual(["name", "updatedAt"]);
  });

  it("cannot read a value moved to another user", async () => {
    await setVariable(store, "ada", "TOKEN", "plain-secret");
    const [{ value }] = await store.db.select().from(variable).where(eq(variable.userId, "ada"));
    await store.db.insert(variable).values({ userId: "bob", name: "TOKEN", value });
    await expect(variablesFor(store, "bob")).rejects.toThrow();
  });

  it("keeps to the limit when requests arrive together", async () => {
    const results = await Promise.all(
      Array.from({ length: MAX_VARIABLES + 5 }, (_, i) => setVariable(store, "cy", `V${i}`, "x")),
    );
    expect(results.filter(Boolean)).toHaveLength(MAX_VARIABLES);
    expect(await setVariable(store, "cy", "V0", "replaced")).toBe(true);
  });

  it.each(["API_KEY", "_x", "VITE_URL"])("allows the name %s", (name) =>
    expect(variableName.safeParse(name).success).toBe(true),
  );

  it.each([
    "",
    "1A",
    "A-B",
    "A B",
    "A=B",
    "PATH",
    "path",
    "LD_PRELOAD",
    "NODE_OPTIONS",
    "BASH_ENV",
  ])("refuses the name %j", (name) => expect(variableName.safeParse(name).success).toBe(false));

  it("limits the value", () => {
    expect(variableInput.safeParse({ value: "x".repeat(4096) }).success).toBe(true);
    expect(variableInput.safeParse({ value: "x".repeat(4097) }).success).toBe(false);
    expect(variableInput.safeParse({ value: "a\0b" }).success).toBe(false);
  });
});
