import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createVault, parseKeys } from "./vault";

const key = () => randomBytes(32).toString("base64");
const [k1, k2] = [`k1:${key()}`, `k2:${key()}`];
const vault = createVault(parseKeys(k1));

describe("vault", () => {
  it.each(["", "print('hi')", "héllo 🌍\n".repeat(10_000)])("reads back what it wrote", (text) => {
    expect(vault.decrypt(vault.encrypt(text, "a"), "a")).toBe(text);
  });

  it("never gives the same result twice", () => {
    expect(vault.encrypt("same", "a")).not.toBe(vault.encrypt("same", "a"));
  });

  it("refuses another context, another key and changed bytes", () => {
    const sealed = vault.encrypt("secret", "snippet:ada:1");
    expect(() => vault.decrypt(sealed, "snippet:bob:1")).toThrow();
    expect(() => createVault(parseKeys(`k1:${key()}`)).decrypt(sealed, "snippet:ada:1")).toThrow();
    expect(() => createVault(parseKeys(k2)).decrypt(sealed, "snippet:ada:1")).toThrow();

    const [version, id, payload] = sealed.split(".");
    const bytes = Buffer.from(payload, "base64url");
    for (const index of [0, 12, bytes.length - 1]) {
      const changed = Buffer.from(bytes);
      changed[index] ^= 1;
      const value = `${version}.${id}.${changed.toString("base64url")}`;
      expect(() => vault.decrypt(value, "snippet:ada:1")).toThrow();
    }
    const short = `${version}.${id}.${bytes.subarray(0, 20).toString("base64url")}`;
    expect(() => vault.decrypt(short, "snippet:ada:1")).toThrow();
  });

  it("reads old values while rotating, and writes with the new key", () => {
    const old = vault.encrypt("secret", "a");
    const rotated = createVault(parseKeys(`${k2},${k1}`));
    expect(rotated.decrypt(old, "a")).toBe("secret");
    expect(rotated.isStale(old)).toBe(true);
    expect(rotated.isStale(rotated.encrypt("secret", "a"))).toBe(false);
  });

  it("rejects bad keys without repeating them", () => {
    const short = randomBytes(16).toString("base64");
    for (const value of ["", key(), `k1:${short}`, `${k1},`, `${k1},${k1}`]) {
      expect(() => parseKeys(value)).toThrow();
    }
    expect(() => parseKeys(`k1:${short}`)).not.toThrow(short);
  });
});
