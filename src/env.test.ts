import { describe, expect, it, vi } from "vitest";
import { appUrl, parseEnv } from "./env";

const valid = {
  DATABASE_URL: "postgresql://user:pass@localhost:5432/app",
  BETTER_AUTH_SECRET: "a".repeat(32),
  ENCRYPTION_KEYS: `k1:${Buffer.alloc(32).toString("base64")}`,
};

describe("parseEnv", () => {
  it("accepts a complete environment", () => {
    expect(parseEnv(valid).APP_URL).toBe("http://localhost:3000");
  });

  it("names every variable that is wrong", () => {
    const run = () => parseEnv({ DATABASE_URL: "mysql://x", BETTER_AUTH_SECRET: "short" });
    expect(run).toThrow(/DATABASE_URL/);
    expect(run).toThrow(/BETTER_AUTH_SECRET/);
  });
});

describe("Google sign-in", () => {
  const GOOGLE_CLIENT_ID = "id";
  const GOOGLE_CLIENT_SECRET = "secret";

  it("is on with both settings", () => {
    const google = { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET };
    expect(parseEnv({ ...valid, ...google })).toMatchObject(google);
  });

  it.each([{ GOOGLE_CLIENT_ID }, { GOOGLE_CLIENT_SECRET }])(
    "is off, and says why, with only %j",
    (google) => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const env = parseEnv({ ...valid, ...google });
      expect(env.GOOGLE_CLIENT_ID).toBeUndefined();
      expect(env.GOOGLE_CLIENT_SECRET).toBeUndefined();
      expect(log).toHaveBeenCalledOnce();
      log.mockRestore();
    },
  );
});

describe("appUrl", () => {
  it("prefers an explicit value", () => {
    expect(appUrl({ APP_URL: "https://a.example", VERCEL_URL: "b.vercel.app" })).toBe(
      "https://a.example",
    );
  });

  it("uses the stable domain in production and the deployment URL in previews", () => {
    const vercel = { VERCEL_URL: "x-123.vercel.app", VERCEL_PROJECT_PRODUCTION_URL: "x.app" };
    expect(appUrl({ ...vercel, VERCEL_ENV: "production" })).toBe("https://x.app");
    expect(appUrl({ ...vercel, VERCEL_ENV: "preview" })).toBe("https://x-123.vercel.app");
  });
});
