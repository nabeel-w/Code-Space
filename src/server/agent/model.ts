import { z } from "zod";
import type { RunUsage } from "../engine/types";

/** What the model has to answer with. Every field is required, as strict schemas demand. */
export const agentReply = z.object({
  message: z.string(),
  files: z.array(z.object({ path: z.string(), code: z.string() })),
  test: z.object({ stdin: z.string(), args: z.array(z.string()) }).nullable(),
});
export type AgentReply = z.infer<typeof agentReply>;

export type AgentAnswer = {
  reply: AgentReply;
  /** Used by the whole conversation so far. */
  tokens: number;
};

/** One conversation with a model. */
export interface AgentConversation {
  ask(prompt: string): Promise<AgentAnswer>;
  /** The credentials as they are now. The provider may have renewed them. */
  credentials(): Promise<string>;
  close(): Promise<RunUsage>;
}

/** Where answers come from. Codex is the only one so far, see codex.ts. */
export interface AgentModel {
  open(credentials: string): Promise<AgentConversation>;
}

/**
 * `limit`: the subscription is used up for now. `expired`: it needs a new sign-in.
 * `failed`: anything else.
 */
export type AgentProblem = "limit" | "expired" | "failed";

export class AgentError extends Error {
  constructor(
    readonly problem: AgentProblem,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
