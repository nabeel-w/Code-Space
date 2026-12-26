import { after } from "next/server";
import { z } from "zod";
import { env } from "@/env";
import { AGENT_TEXT, type AgentEvent } from "@/lib/agent";
import { LANGUAGE_IDS } from "@/lib/languages";
import { TEMPLATE_IDS } from "@/lib/templates";
import { startAgent } from "@/server/agent/agent";
import { codex } from "@/server/agent/codex";
import type { Unavailable } from "@/server/agent/connection";
import { ApiError, denied, readJson, withUser } from "@/server/api";
import { vercelSandbox } from "@/server/engine/vercel-sandbox";
import { previewFiles } from "@/server/live/files";
import { checkFiles } from "@/server/snippets";
import { store } from "@/server/store";

export const maxDuration = 300;

const text = z.string().trim().min(1, "Write a message first").max(AGENT_TEXT.request);

const agentInput = z
  .object({
    kind: z.enum([...LANGUAGE_IDS, ...TEMPLATE_IDS]),
    files: previewFiles,
    message: text,
    history: z
      .array(z.object({ role: z.enum(["user", "agent"]), text: z.string().max(4_000) }))
      .max(AGENT_TEXT.history)
      .default([]),
    lastRun: z
      .object({
        status: z.enum(["success", "compile_error", "runtime_error", "timeout", "output_limit"]),
        stdout: z.string(),
        stderr: z.string(),
        exitCode: z.number().int().nullable(),
      })
      .nullable()
      .default(null),
  })
  .superRefine(({ kind, files }, context) => {
    const message = checkFiles(kind, files);
    if (message) context.addIssue({ code: "custom", message, path: ["files"] });
  });

const UNAVAILABLE: Record<Unavailable, string> = {
  off: "The agent is switched off.",
  expired: "The agent has been signed out and is not available until that is fixed.",
  limit: "The agent has reached the limit of its subscription. Try again in a few hours.",
  busy: "The agent is busy with another request. Try again in a minute.",
};

/** Answers with one JSON event per line, because a use can take a few minutes. */
export const POST = withUser(async (request, user) => {
  const input = await readJson(request, agentInput, 512 * 1024);
  const started = await startAgent(
    { store: store(), model: codex, executor: vercelSandbox, quota: env() },
    user.id,
    input,
    request.signal,
  );
  if (started.kind === "unavailable") {
    throw new ApiError(started.reason === "busy" ? 409 : 503, UNAVAILABLE[started.reason], {
      reason: started.reason,
    });
  }
  if (started.kind === "denied") throw denied(started.denial);

  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  // The user may be gone. The work still has to finish, to save the credentials.
  const ignore = () => {};
  const emit = (event: AgentEvent) =>
    void writer.write(encoder.encode(`${JSON.stringify(event)}\n`)).catch(ignore);
  after(started.work(emit).finally(() => writer.close().catch(ignore)));

  return new Response(readable, {
    headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" },
  });
});
