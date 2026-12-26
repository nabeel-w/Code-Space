/** Limits for one use of the agent. The number of uses is set in src/env.ts. */
export const AGENT_LIMITS = {
  vcpus: 1,
  /** Answers from the model. It can test its code after all but the last. */
  turns: 4,
  /** No further turn starts after this many tokens. */
  tokens: 100_000,
  turnMs: 100_000,
  /** No further turn starts after this long. */
  totalMs: 170_000,
  /** The microVM stops itself after this. */
  sandboxMs: 290_000,
  /** How much of a program's output the model gets to see. */
  outputChars: 6_000,
} as const;

/** Longer than a request can take, so a lock can only expire if its server died. */
export const LOCK_MS = 330_000;
/** How long to wait before trying again once the subscription has hit its limit. */
export const PAUSE_MS = 60 * 60_000;
