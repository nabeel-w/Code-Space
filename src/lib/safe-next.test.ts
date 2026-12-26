import { expect, it } from "vitest";
import { safeNext } from "./safe-next";

it.each([
  ["/workspace?language=python", "/workspace?language=python"],
  ["/profile", "/profile"],
])("keeps %s", (value, expected) => expect(safeNext(value)).toBe(expected));

it.each([
  undefined,
  "",
  "https://evil.example",
  "//evil.example",
  "/\\evil.example",
  "/\t/evil.example",
  "javascript:alert(1)",
  ["/profile"],
])("falls back to the workspace for %j", (value) => expect(safeNext(value)).toBe("/workspace"));
