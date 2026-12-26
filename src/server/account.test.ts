import { createSign, generateKeyPairSync } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/db";
import * as schema from "@/db/schema";
import { createTestDatabase, createTestUser } from "@/db/testing";
import { endOtherSessions, endSession, listSessions, purgeOld } from "./account";
import { budgetUsed } from "./quota";

const APP = "http://localhost:3000";
const PASSWORD = "correct-horse-battery";
const budget = {
  DAILY_CREDITS: 50,
  RUNS_PER_MINUTE: 6,
  BUDGET_CPU_HOURS: 5,
  BUDGET_MEMORY_GB_HOURS: 420,
  BUDGET_SANDBOXES: 5000,
  AGENT_DAILY_USES: 3,
  AGENT_MONTHLY_USES: 300,
};

const mocks = vi.hoisted(() => ({
  db: undefined as unknown,
  host: { stop: vi.fn(), finalUsage: vi.fn() },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: () => mocks.db }));
vi.mock("@/env", () => ({
  env: () => ({
    APP_URL: "http://localhost:3000",
    BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-to-use",
    GOOGLE_CLIENT_ID: "client",
    GOOGLE_CLIENT_SECRET: "secret",
  }),
}));
vi.mock("next/server", () => ({ after: (task: () => unknown) => task() }));
vi.mock("./live/vercel-host", () => ({ vercelLiveHost: mocks.host }));

// Stands in for Google: its published key, and ID tokens signed with it.
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
vi.stubGlobal("fetch", async () =>
  Response.json({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "k", alg: "RS256" }] }),
);
function googleToken(claims: object) {
  const now = Math.floor(Date.now() / 1000);
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const body = `${part({ alg: "RS256", kid: "k" })}.${part({
    iss: "https://accounts.google.com",
    aud: "client",
    iat: now,
    exp: now + 600,
    sub: "google-1",
    email_verified: true,
    ...claims,
  })}`;
  return `${body}.${createSign("RSA-SHA256").update(body).sign(privateKey, "base64url")}`;
}

let db: Database;
async function call(path: string, body: object, cookie = "") {
  const { auth } = await import("./auth");
  const response = await auth().handler(
    new Request(`${APP}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: APP, cookie },
      body: JSON.stringify(body),
    }),
  );
  const cookies = response.headers.getSetCookie().map((value) => value.split(";")[0]);
  return { status: response.status, body: await response.json(), cookie: cookies.join("; ") };
}
const register = (email: string) =>
  call("/sign-up/email", { name: "Ada", email, password: PASSWORD });
const google = (claims: object) =>
  call("/sign-in/social", { provider: "google", idToken: { token: googleToken(claims) } });

beforeEach(async () => {
  vi.resetModules();
  mocks.host.stop.mockReset().mockResolvedValue({ cpuMs: 9000, sandboxMs: 60_000 });
  mocks.host.finalUsage.mockReset().mockResolvedValue(null);
  mocks.db = db = await createTestDatabase();
});

describe("signing in with Google", () => {
  it("creates an account, and stores no tokens or picture", async () => {
    const claims = { email: "ada@example.com", name: `  ${"a".repeat(200)}`, picture: "https://x" };
    const { status, cookie } = await google(claims);
    expect(status).toBe(200);
    expect(cookie).toContain("session_token");
    const [user] = await db.select().from(schema.user);
    expect(user).toMatchObject({ emailVerified: true, image: null, name: "a".repeat(80) });
    const [account] = await db.select().from(schema.account);
    expect(account).toMatchObject({
      providerId: "google",
      accessToken: null,
      refreshToken: null,
      idToken: null,
    });
    expect((await google(claims)).status).toBe(200);
    expect(await db.select().from(schema.user)).toHaveLength(1);
  });

  it("does not join a password account, whose email was never verified", async () => {
    await register("ada@example.com");
    const { status, cookie } = await google({ email: "ada@example.com", name: "Ada" });
    expect(status).toBeGreaterThanOrEqual(400);
    expect(cookie).not.toContain("session_token");
    expect(await db.select().from(schema.account)).toHaveLength(1);
  });

  it("refuses a password sign-up for an email that already uses Google", async () => {
    await google({ email: "ada@example.com", name: "Ada" });
    expect((await register("ada@example.com")).status).toBe(422);
    expect(await db.select().from(schema.account)).toHaveLength(1);
  });

  it("refuses a token that is meant for another app", async () => {
    const result = await google({ email: "ada@example.com", name: "Ada", aud: "someone-else" });
    expect(result.status).toBe(401);
    expect(await db.select().from(schema.user)).toHaveLength(0);
  });
});

describe("deleting an account", () => {
  async function withData() {
    const { cookie } = await register("ada@example.com");
    const [{ id: userId }] = await db.select().from(schema.user);
    const base = { userId, language: "python", verdict: "flag" as const, threatScore: 30 };
    const finding = { rule: "x", category: "x", title: "x", source: "code" } as never;
    const [live] = await db
      .insert(schema.run)
      .values([
        { ...base, kind: "terminal", status: "success", findings: [] },
        { ...base, status: "success", findings: [finding], cpuMs: 3_600_000, sandboxMs: 1000 },
      ])
      .returning();
    const now = new Date();
    await db.insert(schema.liveSandbox).values({
      ...{ id: live.id, userId, kind: "terminal", url: "https://x.vercel.run" },
      ...{ startedAt: now, expiresAt: new Date(now.getTime() + 60_000) },
    });
    await db
      .insert(schema.snippet)
      .values({ userId, title: "x", language: "python", content: "encrypted" });
    await db.insert(schema.variable).values({ userId, name: "KEY", value: "encrypted" });
    return cookie;
  }

  it("removes everything, stops what runs, and keeps the site's budget right", async () => {
    const cookie = await withData();
    expect((await call("/delete-user", { password: PASSWORD }, cookie)).status).toBe(200);

    const { user, session, account, snippet, variable, liveSandbox } = schema;
    for (const table of [user, session, account, snippet, variable, liveSandbox]) {
      expect(await db.select().from(table)).toHaveLength(0);
    }
    expect(mocks.host.stop).toHaveBeenCalledOnce();
    const runs = await db.select().from(schema.run);
    expect(runs).toHaveLength(2);
    expect(runs.every((run) => run.userId === null && run.findings.length === 0)).toBe(true);
    expect(await budgetUsed(db, budget, new Date())).toBeCloseTo((3_600_000 + 9000) / 3.6e6 / 5);
  });

  it("needs the right password, or a session that has only just started", async () => {
    const cookie = await withData();
    expect((await call("/delete-user", { password: "wrong-password" }, cookie)).status).toBe(400);
    await db.update(schema.session).set({ createdAt: new Date(Date.now() - 11 * 60_000) });
    expect((await call("/delete-user", {}, cookie)).status).toBe(400);
    expect(await db.select().from(schema.user)).toHaveLength(1);
  });
});

describe("sessions", () => {
  const session = (id: string, userId: string, days = 1) => ({
    ...{ id, userId, token: `token-${id}`, updatedAt: new Date() },
    expiresAt: new Date(Date.now() + days * 86_400_000),
  });
  beforeEach(async () => {
    await createTestUser(db, "ada");
    await createTestUser(db, "bob");
    await db
      .insert(schema.session)
      .values([
        session("a1", "ada"),
        session("a2", "ada"),
        session("old", "ada", -1),
        session("b1", "bob"),
      ]);
  });
  const ids = async () => (await db.select().from(schema.session)).map(({ id }) => id).sort();

  it("lists the user's own, without their tokens", async () => {
    const sessions = await listSessions(db, "ada");
    expect(sessions.map(({ id }) => id).sort()).toEqual(["a1", "a2"]);
    expect(JSON.stringify(sessions)).not.toContain("token");
  });

  it("only ends the user's own", async () => {
    expect(await endSession(db, "ada", "b1")).toBe(false);
    expect(await endSession(db, "ada", "a2")).toBe(true);
    await endOtherSessions(db, "ada", "a1");
    expect(await ids()).toEqual(["a1", "b1"]);
  });

  it("purges expired sessions and runs that are too old for the graph", async () => {
    const run = {
      ...{ userId: "ada", language: "c", findings: [], threatScore: 0 },
      ...{ status: "success" as const, verdict: "allow" as const },
    };
    await db
      .insert(schema.run)
      .values([run, { ...run, createdAt: new Date(Date.now() - 372 * 86_400_000) }]);
    await purgeOld(db);
    expect(await ids()).toEqual(["a1", "a2", "b1"]);
    expect(await db.select().from(schema.run).where(eq(schema.run.userId, "ada"))).toHaveLength(1);
  });

  it("does not offer the library's list, which includes tokens", async () => {
    const { auth } = await import("./auth");
    const { status } = await auth().handler(new Request(`${APP}/api/auth/list-sessions`));
    expect(status).toBe(404);
  });
});
