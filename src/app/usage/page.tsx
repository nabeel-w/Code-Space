import type { Metadata } from "next";
import { SquareTerminal } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DailyChart } from "@/components/usage/daily-chart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { getUsage, USAGE_DAYS } from "@/server/usage";

export const metadata: Metadata = { title: "Usage", robots: { index: false } };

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

// Terminals are recorded under their kind instead of a language.
function LanguageName({ id }: { id: string }) {
  const known = isProjectKind(id);
  return (
    <span className="flex items-center gap-2 text-muted-foreground">
      {known ? (
        <KindIcon kind={id} />
      ) : (
        <SquareTerminal className="size-4 shrink-0 text-primary" aria-hidden />
      )}
      <span className="truncate">{known ? labelOf(id) : "Terminal"}</span>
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

export default async function UsagePage() {
  const user = await currentUser();
  if (!user) redirect("/login");

  const { credits, totals, daily, languages, recent } = await getUsage(
    db(),
    user.id,
    env().DAILY_CREDITS,
  );
  const share = credits.limit ? credits.left / credits.limit : 0;
  const most = languages[0]?.runs ?? 1;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="font-mono text-2xl font-bold">Usage</h1>
        <Button asChild variant="outline">
          <Link href="/workspace">Back to workspace</Link>
        </Button>
      </header>

      <Card>
        <CardContent className="grid gap-8 md:grid-cols-[2fr_3fr]">
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">Credits left today</p>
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
          </div>
          <dl className="grid grid-cols-2 content-start gap-6 sm:grid-cols-3">
            <Stat
              label="Runs"
              value={totals.runs.toLocaleString("en")}
              note={`Last ${USAGE_DAYS} days`}
            />
            <Stat
              label="Success rate"
              value={totals.successRate === null ? "–" : `${Math.round(totals.successRate * 100)}%`}
              note="Without blocked runs"
            />
            <Stat
              label="CPU time"
              value={`${(totals.cpuMs / 1000).toFixed(0)} s`}
              note="Including start-up"
            />
          </dl>
        </CardContent>
      </Card>

      {recent.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            Nothing here yet. Run some code and your history will show up.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
            <Card>
              <CardContent>
                <DailyChart daily={daily} />
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <h2 className="font-medium">Runs by language</h2>
                <ul className="mt-6 flex flex-col gap-3 text-sm">
                  {languages.map(({ language, runs }) => (
                    <li key={language} className="grid grid-cols-[8rem_1fr] items-center gap-3">
                      <LanguageName id={language} />
                      <span className="flex items-center gap-2">
                        <span
                          className="h-3 min-w-1 rounded-r-[4px] bg-[#00a844]"
                          style={{ width: `${(runs / most) * 85}%` }}
                        />
                        <span className="tabular-nums">{runs}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>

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
    </main>
  );
}
