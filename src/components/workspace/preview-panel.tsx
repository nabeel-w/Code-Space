"use client";

import { ExternalLink, Globe, LoaderCircle, RotateCw, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { useLive, LiveInfo } from "@/hooks/use-live";
import type { ApiFailure } from "@/lib/api-client";
import { CREDIT_COST } from "@/lib/credits";
import { Findings } from "./findings";
import { Notice } from "./notice";
import { TimeLeft } from "./time-left";

type Line = { id: number; level: "log" | "info" | "warn" | "error"; text: string };
const MAX_LINES = 200;
const NOISE = /^\[(?:vite|HMR|Fast Refresh)\]/;
const COLORS = {
  log: "text-foreground",
  info: "text-foreground",
  warn: "text-warning",
  error: "text-destructive",
};

export function PreviewPanel({
  live,
  onStart,
  syncError,
}: {
  live: ReturnType<typeof useLive<LiveInfo>>;
  onStart: () => void;
  syncError: ApiFailure | null;
}) {
  const { state, stop } = live;
  const startButton = (label: string) => (
    <Button onClick={onStart}>
      <Globe aria-hidden /> {label}
    </Button>
  );

  if (state.status === "starting") {
    return (
      <div className="flex items-center gap-2 p-4 font-mono text-sm text-primary" role="status">
        <LoaderCircle className="size-4 animate-spin" aria-hidden /> Starting a dev server…
      </div>
    );
  }
  if (state.status === "running") {
    return <Running key={state.info.id} info={state.info} onStop={stop} syncError={syncError} />;
  }
  if (state.status === "idle" && state.error?.findings.length) {
    return <Findings title={state.error.message} findings={state.error.findings} />;
  }
  if (state.status === "idle" && state.error) {
    return <Notice icon={Globe} title={state.error.message} action={startButton("Try again")} />;
  }
  return (
    <Notice
      icon={Globe}
      title={state.status === "ended" ? "The preview has ended" : "See your project live"}
      action={startButton(state.status === "ended" ? "Start again" : "Start preview")}
    >
      {state.status === "ended"
        ? state.reason
        : `A real dev server with hot reload. It costs ${CREDIT_COST.preview} credits and runs for up to 10 minutes.`}
    </Notice>
  );
}

function Running({
  info,
  onStop,
  syncError,
}: {
  info: LiveInfo;
  onStop: () => void;
  syncError: ApiFailure | null;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [reloads, setReloads] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const nextId = useRef(0);
  const origin = new URL(info.url).origin;

  useEffect(() => {
    const listen = ({ origin: from, source, data }: MessageEvent) => {
      if (from !== origin || source !== frame.current?.contentWindow) return;
      if (data?.type !== "preview-console" || !(data.level in COLORS)) return;
      const text = String(data.text);
      if (NOISE.test(text)) return;
      setLines((previous) => [
        ...previous.slice(1 - MAX_LINES),
        { id: nextId.current++, level: data.level, text },
      ]);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [origin]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b px-2 py-1">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Reload the preview"
          onClick={() => {
            setLines([]);
            setReloads((count) => count + 1);
          }}
        >
          <RotateCw aria-hidden />
        </Button>
        <span className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 font-mono text-xs text-muted-foreground">
          {new URL(info.url).host}
        </span>
        <TimeLeft until={info.endsAt} />
        <Button asChild variant="ghost" size="icon-sm">
          <a href={info.url} target="_blank" rel="noreferrer" aria-label="Open in a new tab">
            <ExternalLink aria-hidden />
          </a>
        </Button>
        <Button variant="ghost" size="sm" onClick={onStop}>
          <Square aria-hidden /> Stop
        </Button>
      </div>
      {syncError &&
        (syncError.findings.length ? (
          <Findings title={syncError.message} findings={syncError.findings} />
        ) : (
          <p role="alert" className="border-b px-4 py-2 text-sm text-destructive">
            {syncError.message}
          </p>
        ))}
      <iframe
        ref={frame}
        key={reloads}
        src={info.url}
        title="Preview of your project"
        // Its own origin, so same-origin does not give it access to this page.
        sandbox="allow-scripts allow-same-origin allow-forms allow-modals"
        className="min-h-0 w-full flex-1 bg-white"
      />
      <details className="shrink-0 border-t" open={lines.length > 0}>
        <summary className="cursor-pointer px-4 py-2 text-sm text-muted-foreground hover:text-foreground">
          Console{lines.length > 0 && ` (${lines.length})`}
        </summary>
        <ol className="max-h-40 overflow-auto px-4 pb-3 font-mono text-xs leading-relaxed">
          {lines.length === 0 && <li className="text-muted-foreground">Nothing logged yet.</li>}
          {lines.map(({ id, level, text }) => (
            <li
              key={id}
              className={`border-b border-border/50 py-1 wrap-anywhere whitespace-pre-wrap ${COLORS[level]}`}
            >
              {text}
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
