import { eq } from "drizzle-orm";
import type { Database } from "@/db";
import { run } from "@/db/schema";
import { EngineError, type Executor, type RunRequest, type RunResult } from "./engine/types";
import { analyze, type Finding } from "./threats/analyze";

type Dependencies = { db: Database; executor: Executor };

export type RunOutcome =
  | { kind: "blocked"; findings: Finding[] }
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
  { db, executor }: Dependencies,
  userId: string,
  request: RunRequest,
): Promise<RunOutcome> {
  const { verdict, score, findings } = analyze(request);
  const [{ id }] = await db
    .insert(run)
    .values({
      userId,
      language: request.language,
      status: verdict === "block" ? "blocked" : "running",
      verdict,
      threatScore: score,
      findings,
    })
    .returning({ id: run.id });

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
    await update({ status: "engine_error" });
    if (!(error instanceof EngineError)) throw error;
    console.error(error);
    return { kind: "unavailable" };
  }
}
