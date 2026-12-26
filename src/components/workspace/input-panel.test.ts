import { expect, it } from "vitest";
import { splitArgs } from "./input-panel";

it.each([
  ["", []],
  ["  a  b ", ["a", "b"]],
  [`--name "Ada Lovelace" -v`, ["--name", "Ada Lovelace", "-v"]],
  [`--name='x y'`, ["--name=x y"]],
  [`"" ''`, ["", ""]],
  [`"it's"`, ["it's"]],
  [`"not closed`, ["not closed"]],
])("splits %j", (text, expected) => expect(splitArgs(text)).toEqual(expected));
