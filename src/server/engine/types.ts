import type { LanguageId } from "@/lib/languages";

export type RunRequest = {
  language: LanguageId;
  code: string;
  stdin: string;
  args: string[];
  /** The user's own environment variables. */
  env: Record<string, string>;
};

export type RunStatus = "success" | "compile_error" | "runtime_error" | "timeout" | "output_limit";

export type RunResult = {
  status: RunStatus;
  stdout: string;
  stderr: string;
  /** Null when the program was killed by a signal. */
  exitCode: number | null;
  signal: string | null;
  /** Time the program ran for, without sandbox start-up or compilation. */
  durationMs: number;
};

/** What the sandbox consumed, as reported by the provider. */
export type RunUsage = { cpuMs: number; networkBytes: number; sandboxMs: number };

export type Execution = {
  result: RunResult;
  /** Destroys the sandbox and reports what it used. Must always be called. */
  dispose: () => Promise<RunUsage>;
};

export interface Executor {
  execute(request: RunRequest): Promise<Execution>;
}

/** The sandbox itself failed, as opposed to the user's program. */
export class EngineError extends Error {}
