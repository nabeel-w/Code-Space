import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

describe("parseEnv", () => {
  it("falls back to localhost", () => {
    expect(parseEnv({}).APP_URL).toBe("http://localhost:3000");
  });

  it("names the variable that is wrong", () => {
    expect(() => parseEnv({ APP_URL: "not a url" })).toThrow(/APP_URL/);
  });
});
