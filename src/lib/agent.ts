import type { ProjectFiles } from "@/lib/project";
import type { RunResult } from "@/server/engine/types";

// Shared by the agent's API and its panel in the workspace.

export const AGENT_TEXT = {
  /** Characters in one request. */
  request: 2_000,
  /** Earlier messages sent along, so a request can refer to them. */
  history: 6,
} as const;

export type AgentMessage = { role: "user" | "agent"; text: string };
export type AgentRun = Pick<RunResult, "status" | "stdout" | "stderr" | "exitCode">;

/** One line of the response to `POST /api/agent`. The last one is `done` or `failed`. */
export type AgentEvent =
  | { type: "thinking" }
  | { type: "running" }
  | { type: "ran"; status: RunResult["status"] | "blocked" | "unavailable" }
  /** `files` holds only what the agent wants to change. Nothing is applied until the user accepts. */
  | { type: "done"; message: string; files: ProjectFiles }
  /** `refunded` is true when this did not count as one of the day's uses. */
  | { type: "failed"; message: string; refunded: boolean };
