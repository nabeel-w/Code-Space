import { eq } from "drizzle-orm";
import { run } from "@/db/schema";
import type { AgentEvent } from "@/lib/agent";
import { isTemplate, type ProjectFiles } from "@/lib/project";
import type { Executor } from "../engine/types";
import { previewFiles } from "../live/files";
import { reserveRun, type Denial, type QuotaConfig } from "../quota";
import { runCode } from "../runs";
import { checkFiles } from "../snippets";
import type { Store } from "../store";
import {
  lockConnection,
  saveCredentials,
  unlockConnection,
  type Lock,
  type Unavailable,
} from "./connection";
import { AGENT_LIMITS } from "./limits";
import {
  AgentError,
  type AgentConversation,
  type AgentModel,
  type AgentProblem,
  type AgentReply,
} from "./model";
import {
  firstPrompt,
  invalidPrompt,
  testPrompt,
  type AgentRequest,
  type TestResult,
} from "./prompt";

type Dependencies = { store: Store; model: AgentModel; executor: Executor; quota: QuotaConfig };
type Emit = (event: AgentEvent) => void;
/** One accepted use of the agent. */
type Job = {
  id: string;
  userId: string;
  request: AgentRequest;
  lock: Lock;
  /** Set when the user has left. */
  cancelled: AbortSignal;
};

export type AgentStart =
  | { kind: "unavailable"; reason: Unavailable }
  | { kind: "denied"; denial: Denial }
  /** Does the work and reports on it. Never throws, and must always be called. */
  | { kind: "started"; work: (emit: Emit) => Promise<void> };

const MESSAGES: Record<AgentProblem, string> = {
  limit: "The agent has reached the limit of its subscription. Try again in a few hours.",
  expired: "The agent has been signed out and is not available until that is fixed.",
  failed: "The agent could not finish this. Try again in a moment.",
};

/** Checks every limit, takes the connection and records the use. */
export async function startAgent(
  dependencies: Dependencies,
  userId: string,
  request: AgentRequest,
  cancelled: AbortSignal,
): Promise<AgentStart> {
  const { store, quota } = dependencies;
  const lock = await lockConnection(store);
  if (typeof lock === "string") return { kind: "unavailable", reason: lock };

  try {
    const reserved = await reserveRun(store.db, quota, userId, {
      kind: "agent",
      language: "agent",
      status: "running",
      verdict: "allow",
      threatScore: 0,
      findings: [],
      vcpus: AGENT_LIMITS.vcpus,
    });
    if ("id" in reserved) {
      const job = { id: reserved.id, userId, request, lock, cancelled };
      return { kind: "started", work: (emit) => work(dependencies, job, emit) };
    }
    await unlockConnection(store.db, lock, null);
    return { kind: "denied", denial: reserved };
  } catch (error) {
    await unlockConnection(store.db, lock, null);
    throw error;
  }
}

async function work(dependencies: Dependencies, job: Job, emit: Emit): Promise<void> {
  const { db } = dependencies.store;
  const started = Date.now();
  const spent = { tokens: 0 };
  let problem: AgentProblem | null = null;
  let conversation: AgentConversation | undefined;

  try {
    emit({ type: "thinking" });
    conversation = await dependencies.model.open(job.lock.credentials);
    emit(await converse(dependencies, job, conversation, spent, emit));
  } catch (error) {
    problem = error instanceof AgentError ? error.problem : "failed";
    console.error(`Agent use ${job.id} failed`, error);
    emit({ type: "failed", message: MESSAGES[problem], refunded: spent.tokens === 0 });
  }

  try {
    await unlockConnection(db, job.lock, problem);
  } catch (error) {
    console.error("Could not unlock the agent", error);
  }
  // Once the model has answered, a use counts even if it failed later. Otherwise a
  // request that always fails would be free.
  const status = !problem ? "success" : spent.tokens ? "runtime_error" : "engine_error";
  const record = (values: Partial<typeof run.$inferInsert>) =>
    db.update(run).set(values).where(eq(run.id, job.id));
  try {
    await record({ status, tokens: spent.tokens, durationMs: Date.now() - started });
    if (conversation) await record(await conversation.close());
  } catch (error) {
    console.error(`Could not record agent use ${job.id}`, error);
  }
}

/** Asks the model, tests what it wrote when it wants that, and asks again. */
async function converse(
  dependencies: Dependencies,
  job: Job,
  conversation: AgentConversation,
  spent: { tokens: number },
  emit: Emit,
): Promise<AgentEvent> {
  const { request } = job;
  const deadline = Date.now() + AGENT_LIMITS.totalMs;
  let prompt = firstPrompt(request);
  // Kept from one answer to the next. After a test that went well, the model often has
  // nothing to add, and then the version that it tested is its answer.
  let changes: ProjectFiles = {};

  for (let turn = 1; ; turn++) {
    let reply: AgentReply;
    try {
      const answer = await conversation.ask(prompt);
      spent.tokens = answer.tokens;
      reply = answer.reply;
    } finally {
      // Also after a failure: the credentials may have been renewed, and then the old ones are void.
      await saveCredentials(dependencies.store, job.lock, await conversation.credentials());
    }
    const last =
      job.cancelled.aborted ||
      turn >= AGENT_LIMITS.turns ||
      spent.tokens >= AGENT_LIMITS.tokens ||
      Date.now() >= deadline;

    const next = {
      ...changes,
      ...Object.fromEntries(reply.files.map(({ path, code }) => [path, code])),
    };
    const files = withChanges(request, next);
    if (typeof files === "string") {
      if (last) throw new AgentError("failed", `The model's files cannot be used: ${files}`);
      prompt = invalidPrompt(files);
    } else if (!reply.test || last) {
      return {
        type: "done",
        message: reply.message,
        files: Object.fromEntries(
          Object.entries(next).filter(([path, code]) => request.files[path] !== code),
        ),
      };
    } else {
      changes = next;
      emit({ type: "running" });
      const result = await test(dependencies, job, files, reply.test);
      emit({
        type: "ran",
        status: result.status === "finished" ? result.run.status : result.status,
      });
      prompt = testPrompt(result, turn + 1 === AGENT_LIMITS.turns);
    }
    emit({ type: "thinking" });
  }
}

/** The project with the agent's changes, or what is wrong with them. */
function withChanges(request: AgentRequest, changes: ProjectFiles): ProjectFiles | string {
  const files = { ...request.files, ...changes };
  const checked = previewFiles.safeParse(files);
  if (!checked.success) return checked.error.issues[0].message;
  return checkFiles(request.kind, files) ?? files;
}

/** Runs the code like the user would: the same check, the same sandbox, the same credits. */
async function test(
  { store: { db }, executor, quota }: Dependencies,
  { userId, request: { kind } }: Job,
  files: ProjectFiles,
  { stdin, args }: NonNullable<AgentReply["test"]>,
): Promise<TestResult> {
  if (isTemplate(kind)) return { status: "unavailable", reason: "Web projects cannot be tested." };
  const outcome = await runCode({ db, executor, quota }, userId, {
    language: kind,
    code: Object.values(files)[0],
    stdin: stdin.slice(0, 16_000),
    args: args.slice(0, 20).map((arg) => arg.slice(0, 200)),
    // Not the user's variables. They can be secrets, and the output goes to the model.
    env: {},
  });
  switch (outcome.kind) {
    case "finished": {
      await outcome.cleanUp();
      const { status, stdout, stderr, exitCode } = outcome.result;
      return { status: "finished", run: { status, stdout, stderr, exitCode } };
    }
    case "blocked":
      return { status: "blocked", findings: outcome.findings };
    case "denied":
      return { status: "unavailable", reason: "The user cannot run more code right now." };
    case "unavailable":
      return { status: "unavailable", reason: "The sandbox is not available right now." };
  }
}
