import { eq } from "drizzle-orm";
import type { Database } from "@/db";
import { run } from "@/db/schema";
import { LIMITS } from "./engine/limits";
import { EngineError, type Executor, type RunRequest, type RunResult } from "./engine/types";
import { reserveRun, type Denial, type QuotaConfig } from "./quota";
import { analyze, type Finding } from "./threats/analyze";

type Dependencies = { db: Database; executor: Executor; quota: QuotaConfig };

export type RunOutcome =
  | { kind: "blocked"; findings: Finding[] }
  | { kind: "denied"; denial: Denial }
  | { kind: "unavailable" }
  | {
      kind: "finished";
      result: RunResult;
      findings: Finding[];
      /** Stops the sandbox and records its usage. Call it once the response is sent. */
      cleanUp: () => Promise<void>;
    };

/** Checks, records and runs a submission. A blocked one never reaches the executor. */
export async function runCode(
  { db, executor, quota }: Dependencies,
  userId: string,
  request: RunRequest,
): Promise<RunOutcome> {
  const { verdict, score, findings } = analyze(request);
  const reserved = await reserveRun(db, quota, userId, {
    kind: "snippet",
    language: request.language,
    status: verdict === "block" ? "blocked" : "running",
    verdict,
    threatScore: score,
    findings,
    vcpus: LIMITS.vcpus,
  });
  if ("reason" in reserved) return { kind: "denied", denial: reserved };
  const { id } = reserved;

  if (verdict === "block") return { kind: "blocked", findings };

  const update = (values: Partial<typeof run.$inferInsert>) =>
    db.update(run).set(values).where(eq(run.id, id));

  try {
    const { result, dispose } = await executor.execute(request);
    await update({ status: result.status, durationMs: result.durationMs });
    return {
      kind: "finished",
      result,
      findings,
      cleanUp: async () => {
        try {
          await update(await dispose());
        } catch (error) {
          console.error(`Could not clean up run ${id}`, error);
        }
      },
    };
  } catch (error) {
    // Not the user's fault, so give the credits back.
    await update({ status: "engine_error", credits: 0 });
    if (!(error instanceof EngineError)) throw error;
    console.error(error);
    return { kind: "unavailable" };
  }
}
