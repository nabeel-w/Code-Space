import type { TemplateId } from "@/lib/templates";
import type { RunUsage } from "../engine/types";

export type ProjectFiles = Record<string, string>;

/** What to run in a live sandbox. `env` holds the user's own variables. */
export type Launch = { env: Record<string, string> } & (
  | { kind: "preview"; template: TemplateId; files: ProjectFiles }
  | { kind: "terminal"; key: string; origin: string }
);

/** Where live sandboxes run. An interface, so the rules around it can be tested without them. */
export interface LiveHost {
  /** Starts the server and resolves with its URL once it answers. */
  start(name: string, launch: Launch, timeoutMs: number): Promise<string>;
  /** Changes files in a preview. */
  write(name: string, template: TemplateId, files: ProjectFiles): Promise<void>;
  /** Moves the sandbox's own deadline back, so that it stops even if the app never asks it to. */
  extend(name: string, byMs: number): Promise<void>;
  stop(name: string): Promise<RunUsage>;
  /** Usage of a sandbox that has already stopped, or null if it is running. */
  finalUsage(name: string): Promise<RunUsage | null>;
}
