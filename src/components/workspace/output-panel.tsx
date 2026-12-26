import { CircleCheck, CircleX, Clock, LoaderCircle, Play, ShieldX } from "lucide-react";
import type { ApiFailure } from "@/lib/api-client";
import type { RunResult } from "@/server/engine/types";
import type { Finding } from "@/server/threats/analyze";
import { Findings } from "./findings";
import { Notice } from "./notice";

export type RunState =
  | { status: "idle" }
  | { status: "running" }
  | { status: "failed"; error: ApiFailure }
  | { status: "done"; result: RunResult & { findings: Finding[] } };

function summary({ status, exitCode, signal, durationMs }: RunResult): string {
  switch (status) {
    case "success":
      return `Finished in ${durationMs} ms`;
    case "compile_error":
      return "Did not compile";
    case "timeout":
      return "Stopped after 10 seconds";
    case "output_limit":
      return "Stopped after 64 KB of output";
    case "runtime_error":
      return signal ? `Killed by ${signal}` : `Exited with code ${exitCode}`;
  }
}

const ICONS = {
  success: CircleCheck,
  compile_error: CircleX,
  runtime_error: CircleX,
  timeout: Clock,
  output_limit: CircleX,
};

export function OutputPanel({ run }: { run: RunState }) {
  if (run.status === "idle") {
    return (
      <Notice icon={Play} title="Run your code to see its output">
        Press Run, or <kbd className="font-mono">Ctrl</kbd>/<kbd className="font-mono">⌘</kbd>{" "}
        <kbd className="font-mono">Enter</kbd> in the editor.
      </Notice>
    );
  }
  if (run.status === "running") {
    return (
      <div className="flex items-center gap-2 p-4 font-mono text-sm text-primary" role="status">
        <LoaderCircle className="size-4 animate-spin" aria-hidden /> Running in a new microVM…
      </div>
    );
  }
  if (run.status === "failed") {
    const { message, findings } = run.error;
    return findings.length ? (
      <Findings title={message} findings={findings} />
    ) : (
      <Notice icon={ShieldX} title={message} />
    );
  }

  const { result } = run;
  const Icon = ICONS[result.status];
  const empty = !result.stdout && !result.stderr;
  return (
    <div className="flex h-full flex-col">
      {result.findings.length > 0 && (
        <Findings title="This run was flagged" findings={result.findings} />
      )}
      <p
        role="status"
        className={`flex shrink-0 items-center gap-2 border-b px-4 py-2 text-sm ${
          result.status === "success" ? "text-primary" : "text-destructive"
        }`}
      >
        <Icon className="size-4" aria-hidden /> {summary(result)}
      </p>
      <div
        tabIndex={0}
        role="region"
        aria-label="Program output"
        className="min-h-0 flex-1 overflow-auto p-4 font-mono text-sm leading-relaxed outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {empty && <p className="text-muted-foreground">The program printed nothing.</p>}
        {result.stdout && <pre className="wrap-anywhere whitespace-pre-wrap">{result.stdout}</pre>}
        {result.stderr && (
          <>
            {result.stdout && <p className="mt-4 mb-1 text-xs text-muted-foreground">stderr</p>}
            <pre className="wrap-anywhere whitespace-pre-wrap text-destructive">
              {result.stderr}
            </pre>
          </>
        )}
      </div>
    </div>
  );
}
