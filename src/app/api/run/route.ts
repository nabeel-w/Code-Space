import { after } from "next/server";
import { z } from "zod";
import { LANGUAGE_IDS } from "@/lib/languages";
import { ApiError, readJson, withUser } from "@/server/api";
import { LIMITS } from "@/server/engine/limits";
import { EngineError } from "@/server/engine/types";
import { vercelSandbox } from "@/server/engine/vercel-sandbox";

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

export const POST = withUser(async (request) => {
  const input = await readJson(request, runInput);
  try {
    const { result, dispose } = await vercelSandbox.execute(input);
    // Answer now and shut the sandbox down afterwards.
    after(() => dispose().catch((error) => console.error("Could not stop a sandbox", error)));
    return Response.json(result);
  } catch (error) {
    if (!(error instanceof EngineError)) throw error;
    console.error(error);
    throw new ApiError(503, "The sandbox is unavailable right now. Try again in a moment.");
  }
});
