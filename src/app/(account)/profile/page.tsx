import type { Metadata } from "next";
import { SquareTerminal } from "lucide-react";
import { redirect } from "next/navigation";
import { ActivityGraph } from "@/components/account/activity-graph";
import { DailyChart } from "@/components/account/daily-chart";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { db } from "@/db";
import type { RecordedStatus } from "@/db/schema";
import { env } from "@/env";
import { KindIcon } from "@/components/tech-icon";
import { isProjectKind, labelOf } from "@/lib/project";
import { currentUser } from "@/server/auth";
import { getActivity, getUsage, USAGE_DAYS } from "@/server/usage";

export const metadata: Metadata = { title: "Profile" };

const STATUS_LABEL: Record<RecordedStatus, string> = {
  success: "Succeeded",
  compile_error: "Compile error",
  runtime_error: "Runtime error",
  timeout: "Timed out",
  output_limit: "Too much output",
  blocked: "Blocked",
  engine_error: "Sandbox failed",
  running: "Not finished",
};

const formatMs = (ms: number | null) =>
  ms === null ? "–" : ms < 10_000 ? `${ms} ms` : `${Math.round(ms / 1000)} s`;

// Terminals and the agent are recorded under their kind instead of a language.
function LanguageName({ id }: { id: string }) {
  const known = isProjectKind(id);
  return (
    <span className="flex items-center gap-2 text-muted-foreground">
      {known ? (
        <KindIcon kind={id} />
      ) : (
        <SquareTerminal className="size-4 shrink-0 text-primary" aria-hidden />
      )}
      <span className="truncate">
        {known ? labelOf(id) : id === "agent" ? "Agent" : "Terminal"}
      </span>
    </span>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold">{value}</dd>
      {note && <dd className="text-sm text-muted-foreground">{note}</dd>}
    </div>
  );
}

const days = (count: number) => `${count} day${count === 1 ? "" : "s"}`;

export default async function ProfilePage() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/profile");

  const [{ credits, totals, daily, recent }, activity] = await Promise.all([
    getUsage(db(), user.id, env().DAILY_CREDITS),
    getActivity(db(), user.id),
  ]);
  const share = credits.limit ? credits.left / credits.limit : 0;
  const most = activity.languages[0]?.runs ?? 1;

  return (
    <>
      <header className="flex items-center gap-4">
        <span
          aria-hidden
          className="flex size-14 shrink-0 items-center justify-center rounded-full border border-primary bg-accent font-mono text-xl font-bold text-primary uppercase"
        >
          {[...user.name][0]}
        </span>
        <div className="min-w-0">
          <h1 className="truncate font-mono text-2xl font-bold">{user.name}</h1>
          <p className="text-sm text-muted-foreground">
            Joined in{" "}
            {user.createdAt.toLocaleDateString("en", {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })}
          </p>
        </div>
      </header>

      <Card>
        <CardContent className="flex flex-col gap-6">
          <h2 className="font-medium">
            {activity.total.toLocaleString("en")} run{activity.total === 1 ? "" : "s"} in the last
            year
          </h2>
          <ActivityGraph days={activity.days} />
          <dl className="grid grid-cols-2 gap-6 border-t pt-6 sm:grid-cols-4">
            <Stat label="Current streak" value={days(activity.streaks.current)} />
            <Stat label="Longest streak" value={days(activity.streaks.longest)} />
            <Stat label="Active" value={days(activity.activeDays)} />
            <Stat
              label="Languages used"
              value={String(
                activity.languages.filter((entry) => isProjectKind(entry.language)).length,
              )}
            />
          </dl>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardContent className="flex flex-col gap-3">
            <h2 className="font-medium">Credits left today</h2>
            <p className="text-5xl font-semibold">
              {credits.left}
              <span className="text-xl font-normal text-muted-foreground"> of {credits.limit}</span>
            </p>
            <div
              role="meter"
              aria-label="Credits left today"
              aria-valuemin={0}
              aria-valuemax={credits.limit}
              aria-valuenow={credits.left}
              className="h-2 overflow-hidden rounded-full bg-accent"
            >
              <div
                className={`h-full rounded-full ${share > 0.2 ? "bg-primary" : share > 0 ? "bg-warning" : ""}`}
                style={{ width: `${share * 100}%` }}
              />
            </div>
            <p className="text-sm text-muted-foreground">
              A run costs 1 credit, a terminal 5 and a live preview 10. Resets at midnight UTC.
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-6 border-t pt-6">
              <Stat
                label="Success rate"
                value={
                  totals.successRate === null ? "–" : `${Math.round(totals.successRate * 100)}%`
                }
                note={`Last ${USAGE_DAYS} days`}
              />
              <Stat
                label="CPU time"
                value={`${(totals.cpuMs / 1000).toFixed(0)} s`}
                note={`Last ${USAGE_DAYS} days`}
              />
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <h2 className="font-medium">Languages in the last year</h2>
            {activity.languages.length === 0 && (
              <p className="mt-6 text-muted-foreground">
                Run some code, and see here what you use most.
              </p>
            )}
            <ul className="mt-6 flex flex-col gap-3 text-sm">
              {activity.languages.map(({ language, runs }) => (
                <li key={language} className="grid grid-cols-[8rem_1fr] items-center gap-3">
                  <LanguageName id={language} />
                  <span className="flex items-center gap-2 tabular-nums">
                    <span
                      className="h-3 min-w-1 rounded-r-[4px] bg-[#00a844]"
                      style={{ width: `${(runs / most) * 65}%` }}
                    />
                    {runs}
                    <span className="text-muted-foreground">
                      {Math.round((runs / activity.total) * 100)}%
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {recent.length > 0 && (
        <>
          <Card>
            <CardContent>
              <DailyChart daily={daily} />
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <h2 className="mb-4 font-medium">Latest runs</h2>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Language</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead className="text-right">Run time</TableHead>
                    <TableHead className="text-right">Started (UTC)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recent.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <LanguageName id={entry.language} />
                      </TableCell>
                      <TableCell>
                        {STATUS_LABEL[entry.status]}
                        {entry.verdict === "flag" && (
                          <Badge variant="outline" className="ml-2 text-warning">
                            Flagged
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMs(entry.kind === "snippet" ? entry.durationMs : entry.sandboxMs)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {entry.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </>
  );
}
