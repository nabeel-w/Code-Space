import type { TemplateId } from "@/lib/templates";
import type { RunUsage } from "../engine/types";

export type PreviewFiles = Record<string, string>;

/** Where previews run. An interface, so the rules around it can be tested without sandboxes. */
export interface PreviewHost {
  /** Starts the dev server and resolves with its URL once it answers. */
  start(
    name: string,
    template: TemplateId,
    files: PreviewFiles,
    env: Record<string, string>,
    timeoutMs: number,
  ): Promise<string>;
  write(name: string, template: TemplateId, files: PreviewFiles): Promise<void>;
  /** Moves the sandbox's own deadline back, so that it stops even if the app never asks it to. */
  extend(name: string, byMs: number): Promise<void>;
  stop(name: string): Promise<RunUsage>;
  /** Usage of a sandbox that has already stopped, or null if it is running or unknown. */
  finalUsage(name: string): Promise<RunUsage | null>;
}
