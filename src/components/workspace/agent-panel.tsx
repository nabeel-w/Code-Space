"use client";

import { Bot, Check, CircleX, FlaskConical, LoaderCircle, Send, Square, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AGENT_TEXT, type AgentEvent, type AgentMessage, type AgentRun } from "@/lib/agent";
import { ApiFailure, apiEvents, messageOf } from "@/lib/api-client";
import type { ProjectFiles, ProjectKind } from "@/lib/project";
import { Changes } from "./changes";
import { Notice } from "./notice";

type Entry =
  | { type: "user"; text: string }
  | { type: "agent"; text: string; files: ProjectFiles; decision: "open" | "accepted" | "rejected" }
  | { type: "test"; status: Extract<AgentEvent, { type: "ran" }>["status"] }
  | { type: "error"; text: string };

const TESTS: Record<Extract<Entry, { type: "test" }>["status"], string> = {
  success: "Tested its code: it ran without errors",
  compile_error: "Tested its code: it did not compile",
  runtime_error: "Tested its code: it stopped with an error",
  timeout: "Tested its code: it took too long",
  output_limit: "Tested its code: it printed too much",
  blocked: "Its code was blocked by the security check",
  unavailable: "Could not test its code",
};

const IDEAS = ["Explain what this code does", "Find and fix the bug", "Make this easier to read"];

const toMessages = (entries: Entry[]): AgentMessage[] =>
  entries
    .flatMap((entry) =>
      entry.type === "user" || entry.type === "agent"
        ? [{ role: entry.type, text: entry.text.slice(0, 4_000) }]
        : [],
    )
    .slice(-AGENT_TEXT.history);

/** Give it a new `key` when another project is opened. */
export function AgentPanel({
  kind,
  files,
  lastRun,
  uses,
  onUses,
  onTest,
  onAccept,
}: {
  kind: ProjectKind;
  files: ProjectFiles;
  lastRun: AgentRun | null;
  uses: { left: number; limit: number };
  onUses: (change: 1 | -1) => void;
  /** The agent ran the program, which costs a credit. */
  onTest: () => void;
  onAccept: (files: ProjectFiles) => void;
}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [step, setStep] = useState<"thinking" | "running" | null>(null);
  const [text, setText] = useState("");
  const request = useRef<AbortController>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    // Not returned: browsers now answer with a promise, which React would call as a clean-up.
    void end.current?.scrollIntoView({ block: "nearest" });
  }, [entries, step]);

  const add = (entry: Entry) => setEntries((list) => [...list, entry]);

  async function send(message: string) {
    const trimmed = message.trim();
    if (!trimmed || step || uses.left === 0) return;
    const controller = new AbortController();
    request.current = controller;
    setText("");
    add({ type: "user", text: trimmed });
    setStep("thinking");
    onUses(-1);

    let finished = false;
    const receive = (event: AgentEvent) => {
      if (controller.signal.aborted) return;
      switch (event.type) {
        case "thinking":
        case "running":
          return setStep(event.type);
        case "ran":
          if (event.status !== "blocked" && event.status !== "unavailable") onTest();
          return add({ type: "test", status: event.status });
        case "done":
          finished = true;
          return add({
            type: "agent",
            text: event.message,
            files: event.files,
            decision: "open",
          });
        case "failed":
          finished = true;
          if (event.refunded) onUses(1);
          return add({ type: "error", text: event.message });
      }
    };

    try {
      const body = { kind, files, message: trimmed, history: toMessages(entries), lastRun };
      await apiEvents<AgentEvent>("/api/agent", body, receive, controller.signal);
      if (!finished) throw new ApiFailure("The connection to the agent was lost.", 0);
    } catch (error) {
      if (controller.signal.aborted) return;
      // Refused before it started, so it did not count.
      if (error instanceof ApiFailure && error.status) onUses(1);
      add({ type: "error", text: messageOf(error) });
    } finally {
      if (request.current === controller) setStep(null);
    }
  }

  function stop() {
    request.current?.abort();
    setStep(null);
    add({ type: "error", text: "Stopped. This still counts as one use." });
  }

  const decide = (index: number, decision: "accepted" | "rejected") => {
    const entry = entries[index];
    if (entry.type !== "agent") return;
    if (decision === "accepted") onAccept(entry.files);
    setEntries((list) => list.map((item, at) => (at === index ? { ...entry, decision } : item)));
  };

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-auto" aria-live="polite">
        {entries.length === 0 ? (
          <Notice
            icon={Bot}
            title="Ask the agent about your code"
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {IDEAS.map((idea) => (
                  <Button key={idea} variant="outline" size="sm" onClick={() => setText(idea)}>
                    {idea}
                  </Button>
                ))}
              </div>
            }
          >
            It can explain, fix or change what is in the editor, and test it first. You decide
            whether to use its changes.
          </Notice>
        ) : (
          <ol className="space-y-4 p-4 text-sm">
            {entries.map((entry, index) => (
              <li key={index}>
                {entry.type === "user" && (
                  <p className="ml-8 rounded bg-muted px-3 py-2 wrap-anywhere whitespace-pre-wrap">
                    <span className="sr-only">You: </span>
                    {entry.text}
                  </p>
                )}
                {entry.type === "test" && (
                  <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <FlaskConical className="size-3.5 shrink-0" aria-hidden /> {TESTS[entry.status]}
                  </p>
                )}
                {entry.type === "error" && (
                  <p className="flex items-center gap-2 text-destructive">
                    <CircleX className="size-4 shrink-0" aria-hidden /> {entry.text}
                  </p>
                )}
                {entry.type === "agent" && (
                  <Answer entry={entry} current={files} onDecide={(next) => decide(index, next)} />
                )}
              </li>
            ))}
          </ol>
        )}
        {step && (
          <p
            className="flex items-center gap-2 px-4 pb-4 font-mono text-sm text-primary"
            role="status"
          >
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
            {step === "running" ? "Testing its code…" : "Thinking…"}
          </p>
        )}
        <div ref={end} />
      </div>

      <form
        className="shrink-0 border-t p-3"
        onSubmit={(event) => {
          event.preventDefault();
          void send(text);
        }}
      >
        <div className="flex items-end gap-2">
          <Textarea
            aria-label="Message to the agent"
            placeholder={uses.left ? "What should it do?" : "No uses left today"}
            value={text}
            maxLength={AGENT_TEXT.request}
            disabled={uses.left === 0}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              void send(text);
            }}
            className="max-h-40 min-h-9"
          />
          {step ? (
            <Button type="button" variant="outline" size="icon-lg" aria-label="Stop" onClick={stop}>
              <Square aria-hidden />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon-lg"
              aria-label="Send"
              disabled={!text.trim() || uses.left === 0}
            >
              <Send aria-hidden />
            </Button>
          )}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {uses.left} of {uses.limit} uses left today. Your message, code and last output are sent
          to OpenAI, so leave out secrets.
        </p>
      </form>
    </div>
  );
}

function Answer({
  entry,
  current,
  onDecide,
}: {
  entry: Extract<Entry, { type: "agent" }>;
  current: ProjectFiles;
  onDecide: (decision: "accepted" | "rejected") => void;
}) {
  const changes = Object.entries(entry.files);
  return (
    <div className="space-y-3">
      {/* Plain text on purpose: links or images in an answer could leak what it has seen. */}
      <p className="wrap-anywhere whitespace-pre-wrap">
        <span className="sr-only">Agent: </span>
        {entry.text}
      </p>
      {changes.length > 0 && entry.decision === "open" && (
        <>
          {changes.map(([path, code]) => (
            <Changes key={path} path={path} from={current[path] ?? ""} to={code} />
          ))}
          <div className="flex gap-2">
            <Button size="sm" onClick={() => onDecide("accepted")}>
              <Check aria-hidden /> Accept
            </Button>
            <Button size="sm" variant="outline" onClick={() => onDecide("rejected")}>
              <X aria-hidden /> Reject
            </Button>
          </div>
        </>
      )}
      {changes.length > 0 && entry.decision !== "open" && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          {entry.decision === "accepted" ? (
            <Check className="size-3.5 text-primary" aria-hidden />
          ) : (
            <X className="size-3.5" aria-hidden />
          )}
          {entry.decision === "accepted" ? "Changes accepted" : "Changes rejected"}
        </p>
      )}
    </div>
  );
}
