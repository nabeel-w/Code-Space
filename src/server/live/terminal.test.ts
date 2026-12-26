import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { terminalKey, terminalToken } from "./terminal";

describe("terminal tokens", () => {
  it("are signed with a key that belongs to one terminal", () => {
    expect(terminalKey("secret", "a")).toBe(terminalKey("secret", "a"));
    expect(terminalKey("secret", "a")).not.toBe(terminalKey("secret", "b"));
    expect(terminalKey("other", "a")).not.toBe(terminalKey("secret", "a"));
  });

  it("carry an expiry and are never the same", () => {
    const token = terminalToken("secret", "a", 1000);
    const [expiry, nonce, signature] = token.split(".");
    expect(Number(expiry)).toBe(61_000);
    expect(signature).toBe(
      createHmac("sha256", terminalKey("secret", "a"))
        .update(`${expiry}.${nonce}`)
        .digest("base64url"),
    );
    expect(terminalToken("secret", "a", 1000)).not.toBe(token);
  });
});
