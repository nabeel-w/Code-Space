import { z } from "zod";
import { getLanguage } from "@/lib/languages";
import { LIMITS } from "./limits";
import { EngineError, type RunRequest, type RunResult } from "./types";

/** The unprivileged account created by scripts/build-snapshot.mjs. */
export const RUNNER = { uid: 2000, gid: 2000 };

/** Hides the rest of the microVM from user code. From sandbox/jail. */
export const JAIL = "/opt/jail/jail.sh";

export type Job = {
  dir: string;
  path: string;
  /** Owner of the files. Unset in tests, which run outside a sandbox. */
  user?: { uid: number; gid: number };
  /** The script that starts programs in a jail. Unset in tests. */
  jail?: string;
  files: Record<string, string>;
  env: Record<string, string>;
  outputBytes: number;
  compile?: { command: string[]; timeoutMs: number };
  run: { command: string[]; timeoutMs: number; stdin: string };
};

export function createJob({ language, code, stdin, args, env }: RunRequest): Job {
  const { file, compile, run } = getLanguage(language);
  return {
    dir: "/work",
    path: "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    user: RUNNER,
    jail: JAIL,
    files: { [file]: code },
    env,
    outputBytes: LIMITS.outputBytes,
    ...(compile && { compile: { command: [...compile], timeoutMs: LIMITS.compileMs } }),
    run: { command: [...run, ...args], timeoutMs: LIMITS.runMs, stdin },
  };
}

const stage = z.object({
  stdout: z.string(),
  stderr: z.string(),
  exitCode: z.number().nullable(),
  signal: z.string().nullable(),
  stoppedBy: z.enum(["timeout", "output_limit"]).nullable(),
  durationMs: z.number(),
});
const driverOutput = z.object({ compile: stage.optional(), run: stage.optional() });

export function readResult(output: string): RunResult {
  let parsed: z.infer<typeof driverOutput>;
  try {
    parsed = driverOutput.parse(JSON.parse(output));
  } catch (cause) {
    throw new EngineError("The sandbox returned an unreadable result.", { cause });
  }

  const last = parsed.run ?? parsed.compile;
  if (!last) throw new EngineError("The sandbox returned an empty result.");
  const { stoppedBy, ...rest } = last;

  let status: RunResult["status"];
  if (stoppedBy) status = stoppedBy;
  else if (!parsed.run) status = "compile_error";
  else status = last.exitCode === 0 ? "success" : "runtime_error";

  // Show compiler warnings even when the program went on to run.
  const warnings = parsed.run ? (parsed.compile?.stderr ?? "") : "";
  return { ...rest, stderr: warnings + rest.stderr, status };
}
