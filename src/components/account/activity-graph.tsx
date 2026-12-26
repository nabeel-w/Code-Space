"use client";

import { useState, type PointerEvent } from "react";
import type { ActivityDay } from "@/lib/activity";

// One hue, from the surface to the brightest. Fixed steps, so a color always means the same.
const LEVELS = [
  { from: 0, color: "#16211a" },
  { from: 1, color: "#0b4f28" },
  { from: 3, color: "#0a7d3c" },
  { from: 8, color: "#00b84c" },
  { from: 20, color: "#00ff66" },
];
const colorOf = (runs: number) => LEVELS.findLast(({ from }) => runs >= from)!.color;

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en", { timeZone: "UTC", ...options });
const describe = ({ date, runs }: ActivityDay) => ({
  count: `${runs || "No"} run${runs === 1 ? "" : "s"}`,
  day: format(date, { weekday: "short", month: "short", day: "numeric", year: "numeric" }),
});

/** Runs per day for the last year. The days start on a Monday, and each column is a week. */
export function ActivityGraph({ days }: { days: ActivityDay[] }) {
  const [active, setActive] = useState<{ index: number; x: number; y: number } | null>(null);

  const weeks = Math.ceil(days.length / 7);
  const months = Array.from({ length: weeks }, (_, week) => days[week * 7].date).flatMap(
    (date, week, all) =>
      // Skipped when the next month's label would run into it.
      date.slice(0, 7) !== all[week - 1]?.slice(0, 7) &&
      (week > 0 || date.slice(0, 7) === all[3].slice(0, 7))
        ? [{ week, label: format(date, { month: "short" }) }]
        : [],
  );
  const totals = Map.groupBy(days, ({ date }) => date.slice(0, 7));

  function point(event: PointerEvent) {
    const cell = event.target as HTMLElement;
    const index = Number(cell.dataset.day ?? NaN);
    if (Number.isNaN(index)) return setActive(null);
    const { left, top, width } = cell.getBoundingClientRect();
    setActive({ index, x: left + width / 2, y: top });
  }

  return (
    <div>
      {/* Right to left, so that a small screen starts at today. */}
      <div dir="rtl" className="overflow-x-auto pb-2" onScroll={() => setActive(null)}>
        <div
          dir="ltr"
          aria-hidden
          className="mx-auto grid w-max grid-flow-col grid-rows-[1rem_repeat(7,0.8125rem)] gap-[3px] text-xs leading-none text-muted-foreground"
          onPointerOver={point}
          onPointerLeave={() => setActive(null)}
        >
          {["Mon", "Wed", "Fri"].map((label, index) => (
            <span
              key={label}
              className="pr-1.5 leading-[0.8125rem]"
              style={{ gridColumn: 1, gridRow: 2 + index * 2 }}
            >
              {label}
            </span>
          ))}
          {months.map(({ week, label }) => (
            <span
              key={week}
              className="w-0 whitespace-nowrap"
              style={{ gridColumn: week + 2, gridRow: 1 }}
            >
              {label}
            </span>
          ))}
          {days.map(({ date, runs }, index) => (
            <span
              key={date}
              data-day={index}
              className="size-[0.8125rem] rounded-[3px] outline-offset-1 hover:outline hover:outline-foreground"
              style={{
                background: colorOf(runs),
                gridColumn: Math.floor(index / 7) + 2,
                gridRow: (index % 7) + 2,
              }}
            />
          ))}
        </div>
      </div>

      {active && (
        <div
          role="presentation"
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded border border-input bg-popover px-3 py-2 text-sm whitespace-nowrap shadow-lg"
          style={{ left: Math.min(Math.max(active.x, 90), innerWidth - 90), top: active.y - 8 }}
        >
          <p className="font-semibold">{describe(days[active.index]).count}</p>
          <p className="text-muted-foreground">{describe(days[active.index]).day}</p>
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-start justify-between gap-x-6 gap-y-3 text-sm text-muted-foreground">
        <details>
          <summary className="cursor-pointer hover:text-foreground">Show as a table</summary>
          <table className="mt-3 text-left tabular-nums">
            <thead>
              <tr>
                <th className="py-1 pr-10 font-normal">Month</th>
                <th className="py-1 pr-10 text-right font-normal">Runs</th>
                <th className="py-1 text-right font-normal">Active days</th>
              </tr>
            </thead>
            <tbody className="text-foreground">
              {[...totals].reverse().map(([month, entries]) => (
                <tr key={month} className="border-t border-border">
                  <td className="py-1 pr-10">
                    {format(`${month}-01`, { month: "long", year: "numeric" })}
                  </td>
                  <td className="py-1 pr-10 text-right">
                    {entries.reduce((total, { runs }) => total + runs, 0)}
                  </td>
                  <td className="py-1 text-right">{entries.filter(({ runs }) => runs).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        <p className="flex items-center gap-1.5" aria-hidden>
          Fewer
          {LEVELS.map(({ color }) => (
            <span key={color} className="size-3 rounded-[3px]" style={{ background: color }} />
          ))}
          More
        </p>
      </div>
    </div>
  );
}
