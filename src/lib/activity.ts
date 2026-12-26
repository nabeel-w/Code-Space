const DAY = 24 * 60 * 60 * 1000;
export const ACTIVITY_WEEKS = 53;

export type ActivityDay = { date: string; runs: number };

export const dateOf = (time: Date | number) => new Date(time).toISOString().slice(0, 10);

/** The Monday, in UTC, that the activity graph starts on. */
export function activityStart(now: Date): Date {
  const today = Math.floor(now.getTime() / DAY) * DAY;
  const sinceMonday = (new Date(today).getUTCDay() + 6) % 7;
  return new Date(today - (sinceMonday + (ACTIVITY_WEEKS - 1) * 7) * DAY);
}

/** One entry for every day from the start of the graph until today. */
export function fillDays(counts: Map<string, number>, now: Date): ActivityDay[] {
  const start = activityStart(now).getTime();
  const length = Math.floor((now.getTime() - start) / DAY) + 1;
  return Array.from({ length }, (_, index) => {
    const date = dateOf(start + index * DAY);
    return { date, runs: counts.get(date) ?? 0 };
  });
}

/** Days in a row with at least one run. Today only counts once it has one. */
export function streaks(days: ActivityDay[]): { current: number; longest: number } {
  let length = 0;
  let longest = 0;
  let beforeToday = 0;
  days.forEach(({ runs }, index) => {
    if (index === days.length - 1) beforeToday = length;
    length = runs ? length + 1 : 0;
    longest = Math.max(longest, length);
  });
  return { current: length || beforeToday, longest };
}
