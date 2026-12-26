import { describe, expect, it } from "vitest";
import { activityStart, fillDays, streaks } from "./activity";

const days = (...runs: number[]) => runs.map((count) => ({ date: "", runs: count }));

describe("activity graph", () => {
  it.each(["2026-12-27T23:59:59Z", "2026-12-28T00:00:00Z", "2028-02-29T12:00:00Z"])(
    "starts on a Monday, 53 weeks back, for %s",
    (time) => {
      const now = new Date(time);
      const start = activityStart(now);
      expect(start.getUTCDay()).toBe(1);
      const filled = fillDays(new Map(), now);
      expect(Math.ceil(filled.length / 7)).toBe(53);
      expect(filled[0].date).toBe(start.toISOString().slice(0, 10));
      expect(filled.at(-1)!.date).toBe(time.slice(0, 10));
    },
  );
});

describe("streaks", () => {
  it.each([
    [days(), 0, 0],
    [days(0, 0), 0, 0],
    [days(1, 1, 0, 1), 1, 2],
    [days(0, 1, 2, 3), 3, 3],
    // Not over yet: there is still time to run something today.
    [days(0, 1, 1, 0), 2, 2],
    [days(1, 1, 0, 0), 0, 2],
  ])("%j", (input, current, longest) => {
    expect(streaks(input)).toEqual({ current, longest });
  });
});
