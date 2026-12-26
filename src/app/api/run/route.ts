import { after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { env } from "@/env";
import { LANGUAGE_IDS } from "@/lib/languages";
import { ApiError, blocked, denied, readJson, withUser } from "@/server/api";
import { LIMITS } from "@/server/engine/limits";
import { vercelSandbox } from "@/server/engine/vercel-sandbox";
import { settleExpired } from "@/server/previews/previews";
import { vercelPreviewHost } from "@/server/previews/vercel-host";
import { runCode } from "@/server/runs";
import { store } from "@/server/store";
import { variablesFor } from "@/server/variables";

export const maxDuration = 60;

const bytes = (limit: number) =>
  z
    .string()
    .refine((value) => Buffer.byteLength(value) <= limit, `Must be at most ${limit / 1024} KB`);

const runInput = z.object({
  language: z.enum(LANGUAGE_IDS),
  code: bytes(LIMITS.codeBytes).refine((value) => value.trim() !== "", "Write some code first"),
  stdin: bytes(LIMITS.stdinBytes).default(""),
  args: z.array(z.string().max(LIMITS.argLength)).max(LIMITS.args).default([]),
});

export const POST = withUser(async (request, user) => {
  const input = await readJson(request, runInput);
  // Keeps the site budget up to date with previews that stopped by themselves.
  after(() => settleExpired({ db: db(), host: vercelPreviewHost }));
  const outcome = await runCode({ db: db(), executor: vercelSandbox, quota: env() }, user.id, {
    ...input,
    env: await variablesFor(store(), user.id),
  });

  if (outcome.kind === "denied") throw denied(outcome.denial);

  if (outcome.kind === "blocked") throw blocked(outcome.findings);
  if (outcome.kind === "unavailable") {
    throw new ApiError(503, "The sandbox is unavailable right now. Try again in a moment.");
  }
  // Answer now, then stop the sandbox and record what it used.
  after(outcome.cleanUp);
  return Response.json({ ...outcome.result, findings: outcome.findings });
});
