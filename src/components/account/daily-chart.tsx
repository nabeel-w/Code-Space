"use client";

import { useState } from "react";
import type { Usage } from "@/server/usage";

// Checked for colour-blind separation on the card surface. The order matters:
// succeeded and blocked are the weakest pair, so failed sits between them.
const SERIES = [
  { key: "succeeded", label: "Succeeded", color: "#00a844" },
  { key: "failed", label: "Failed", color: "#3987e5" },
  { key: "blocked", label: "Blocked", color: "#d55181" },
] as const;

const formatDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

function axisMax(value: number): number {
  const steps = [4, 10, 20, 40, 60, 100];
  return steps.find((step) => step >= value) ?? Math.ceil(value / 100) * 100;
}

export function DailyChart({ daily }: { daily: Usage["daily"] }) {
  const [active, setActive] = useState<number | null>(null);
  const totals = daily.map((day) => day.succeeded + day.failed + day.blocked);
  const max = axisMax(Math.max(...totals));

  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className="font-medium">Runs per day</h2>
        <ul className="flex gap-4 text-sm text-muted-foreground">
          {SERIES.map(({ key, label, color }) => (
            <li key={key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[2px]" style={{ background: color }} aria-hidden />
              {label}
            </li>
          ))}
        </ul>
      </figcaption>

      <div className="mt-6 flex gap-3">
        <div
          className="flex h-44 flex-col justify-between text-right text-xs text-muted-foreground tabular-nums"
          aria-hidden
        >
          {[max, max / 2, 0].map((tick) => (
            <span key={tick} className="h-0 -translate-y-2">
              {tick}
            </span>
          ))}
        </div>
        <div className="relative mr-3 min-w-0 flex-1">
          <div className="absolute inset-x-0 top-0 flex h-44 flex-col justify-between" aria-hidden>
            {[0, 1, 2].map((line) => (
              <div key={line} className="border-t border-border" />
            ))}
          </div>
          <ol className="relative flex">
            {daily.map((day, index) => (
              <li
                key={day.date}
                className="group relative min-w-0 flex-1"
                onPointerEnter={() => setActive(index)}
                onPointerLeave={() => setActive(null)}
              >
                <button
                  type="button"
                  className="block w-full"
                  onFocus={() => setActive(index)}
                  onBlur={() => setActive(null)}
                  aria-label={`${formatDay(day.date)}: ${SERIES.map(({ key, label }) => `${day[key]} ${label.toLowerCase()}`).join(", ")}`}
                >
                  <span className="mx-auto flex h-44 w-3/5 max-w-6 flex-col-reverse gap-0.5 group-hover:brightness-125">
                    {SERIES.filter(({ key }) => day[key] > 0).map(({ key, color }) => (
                      <span
                        key={key}
                        className="block last:rounded-t-[4px]"
                        style={{ background: color, height: `${(day[key] / max) * 100}%` }}
                      />
                    ))}
                  </span>
                  <span
                    className={`mt-2 block text-xs whitespace-nowrap text-muted-foreground ${
                      index % 3 === 1 ? "" : "invisible"
                    }`}
                  >
                    {formatDay(day.date)}
                  </span>
                </button>
                {active === index && (
                  <div
                    role="presentation"
                    className={`pointer-events-none absolute top-0 z-10 rounded border border-input bg-popover px-3 py-2 text-sm whitespace-nowrap shadow-lg ${
                      index < daily.length / 2 ? "left-full" : "right-full"
                    }`}
                  >
                    <p className="mb-1 text-muted-foreground">{formatDay(day.date)}</p>
                    {SERIES.map(({ key, label, color }) => (
                      <p key={key} className="flex items-center gap-2">
                        <span className="h-0.5 w-3" style={{ background: color }} />
                        <span className="font-semibold tabular-nums">{day[key]}</span>
                        <span className="text-muted-foreground">{label}</span>
                      </p>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
          Show as a table
        </summary>
        <table className="mt-3 w-full max-w-md text-left tabular-nums">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 font-normal">Day</th>
              {SERIES.map(({ key, label }) => (
                <th key={key} className="py-1 text-right font-normal">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {daily.map((day) => (
              <tr key={day.date} className="border-t border-border">
                <td className="py-1">{formatDay(day.date)}</td>
                {SERIES.map(({ key }) => (
                  <td key={key} className="py-1 text-right">
                    {day[key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
