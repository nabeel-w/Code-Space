import { beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/db";
import { run, type RunKind } from "@/db/schema";
import { createTestDatabase, createTestUser } from "@/db/testing";
import { budgetUsed, creditsUsed, reserveRun, type QuotaConfig } from "./quota";
import { getActivity, getUsage } from "./usage";

const config: QuotaConfig = {
  DAILY_CREDITS: 20,
  RUNS_PER_MINUTE: 100,
  BUDGET_CPU_HOURS: 5,
  BUDGET_MEMORY_GB_HOURS: 420,
  BUDGET_SANDBOXES: 5000,
  AGENT_DAILY_USES: 3,
  AGENT_MONTHLY_USES: 300,
};
const noon = new Date("2026-12-26T12:00:00Z");
const at = (time: string) => new Date(`2026-12-26T${time}Z`);
const values = {
  kind: "snippet" as RunKind,
  language: "python",
  status: "success" as const,
  verdict: "allow" as const,
  threatScore: 0,
  findings: [],
};
let db: Database;

beforeEach(async () => {
  db = await createTestDatabase();
  await createTestUser(db, "ada");
  await createTestUser(db, "bob");
});

const reserve = (user = "ada", overrides = {}, now = noon, settings = {}) =>
  reserveRun(db, { ...config, ...settings }, user, { ...values, ...overrides }, now);

describe("credits", () => {
  it("charges 1 for a snippet and 10 for a preview", async () => {
    await reserve();
    await reserve("ada", { kind: "preview" });
    expect(await creditsUsed(db, "ada", noon)).toBe(11);
  });

  it("refuses a preview that costs more than is left, but still allows a snippet", async () => {
    for (let i = 0; i < 11; i++) await reserve();
    expect(await reserve("ada", { kind: "preview" })).toEqual({
      reason: "credits",
      needed: 10,
      left: 9,
      retryAfter: 12 * 60 * 60,
    });
    expect(await reserve()).toHaveProperty("id");
  });

  it("cannot be passed by sending requests in parallel", async () => {
    const results = await Promise.all(Array.from({ length: 40 }, () => reserve()));
    expect(results.filter((result) => "id" in result)).toHaveLength(20);
  });

  it("resets at midnight UTC and is separate for each user", async () => {
    for (let i = 0; i < 20; i++) await reserve("ada", {}, at("23:30:00"));
    expect(await reserve("ada", {}, at("23:59:59"))).toMatchObject({ reason: "credits" });
    expect(await reserve("bob", {}, at("23:59:59"))).toHaveProperty("id");
    expect(await reserve("ada", {}, new Date("2026-12-27T00:00:00Z"))).toHaveProperty("id");
  });
});

describe("rate limit", () => {
  it("says how long to wait, then lets the user through", async () => {
    const settings = { RUNS_PER_MINUTE: 2 };
    await reserve("ada", {}, at("12:00:00"), settings);
    await reserve("ada", {}, at("12:00:20"), settings);
    expect(await reserve("ada", {}, at("12:00:30"), settings)).toEqual({
      reason: "rate",
      retryAfter: 30,
    });
    expect(await reserve("ada", {}, at("12:01:01"), settings)).toHaveProperty("id");
  });

  it("counts blocked code, which costs no credits", async () => {
    const settings = { RUNS_PER_MINUTE: 1, DAILY_CREDITS: 0 };
    expect(await reserve("ada", { status: "blocked" }, noon, settings)).toHaveProperty("id");
    expect(await reserve("ada", { status: "blocked" }, noon, settings)).toMatchObject({
      reason: "rate",
    });
  });
});

describe("site budget", () => {
  const spend = (cpuHours: number, createdAt = noon) =>
    db
      .insert(run)
      .values({ ...values, userId: "bob", cpuMs: Math.round(cpuHours * 3_600_000), createdAt });

  it("stops previews first and snippets later", async () => {
    await spend(4.1); // 82% of 5 hours
    expect(await reserve("ada", { kind: "preview" })).toEqual({ reason: "budget" });
    expect(await reserve()).toHaveProperty("id");

    await spend(0.7); // 96%
    expect(await reserve()).toEqual({ reason: "budget" });
  });

  it("uses whichever resource is closest to running out", async () => {
    await db.insert(run).values({
      ...values,
      userId: "bob",
      createdAt: noon,
      vcpus: 2,
      sandboxMs: 105 * 3_600_000, // 105 h at 4 GB is 420 GB-hours
      cpuMs: 1000,
    });
    expect(await budgetUsed(db, config, noon)).toBeCloseTo(1);
  });

  it("forgets usage older than 30 days", async () => {
    await spend(5, new Date("2026-11-20T00:00:00Z"));
    expect(await budgetUsed(db, config, noon)).toBe(0);
  });
});

describe("getUsage", () => {
  it("summarises only the user's own runs, with a row for every day", async () => {
    await reserve("ada", {}, new Date("2026-12-20T10:00:00Z"));
    await reserve("ada", { status: "timeout", language: "c" });
    await reserve("ada", { status: "blocked" });
    await reserve("ada", { status: "running" });
    await reserve("bob");

    const usage = await getUsage(db, "ada", 20, noon);
    expect(usage.credits).toEqual({ limit: 20, left: 18, resetsAt: "2026-12-27T00:00:00.000Z" });
    expect(usage.totals).toEqual({ runs: 4, cpuMs: 0, successRate: 0.5 });
    expect(usage.daily).toHaveLength(14);
    expect(usage.daily.at(-1)).toEqual({ date: "2026-12-26", succeeded: 0, failed: 1, blocked: 1 });
    expect(usage.daily.find((day) => day.date === "2026-12-20")?.succeeded).toBe(1);
    expect(usage.languages).toEqual([
      { language: "python", runs: 3 },
      { language: "c", runs: 1 },
    ]);
    expect(usage.recent).toHaveLength(4);
  });
});

describe("getActivity", () => {
  it("covers a year of the user's own runs", async () => {
    await reserve("ada", {}, new Date("2025-12-21T10:00:00Z")); // Before the graph starts.
    await reserve("ada", {}, new Date("2026-02-01T10:00:00Z"));
    await reserve("ada", { language: "c" }, new Date("2026-12-25T10:00:00Z"));
    await reserve("ada", { language: "c" });
    await reserve("bob");

    const activity = await getActivity(db, "ada", noon);
    expect(activity.total).toBe(3);
    expect(activity.activeDays).toBe(3);
    expect(activity.streaks).toEqual({ current: 2, longest: 2 });
    expect(activity.languages[0]).toEqual({ language: "c", runs: 2 });
    expect(activity.days.at(-1)).toEqual({ date: "2026-12-26", runs: 1 });
    expect(activity.days.find(({ date }) => date === "2026-02-01")?.runs).toBe(1);
  });
});
