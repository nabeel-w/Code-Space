import type { LiveKind } from "@/db/schema";

const MINUTE = 60_000;

type Limits = {
  vcpus: number;
  /** Longest the sandbox can live. */
  sessionMs: number;
  /** Stops this long after the last heartbeat or edit. */
  idleMs: number;
  /** CPU time after which the guard stops everything the user runs. */
  cpuSeconds: number;
};

export const LIVE_LIMITS: Record<LiveKind, Limits> = {
  preview: { vcpus: 2, sessionMs: 10 * MINUTE, idleMs: 3 * MINUTE, cpuSeconds: 180 },
  terminal: { vcpus: 1, sessionMs: 20 * MINUTE, idleMs: 3 * MINUTE, cpuSeconds: 120 },
};

/** How long to wait for the server in a sandbox to answer. */
export const READY_MS = 30_000;

export const FILE_LIMITS = {
  /** Edits per preview. */
  writes: 400,
  files: 20,
  totalBytes: 256 * 1024,
} as const;

/** The new expiry after activity: a few minutes from now, but never past the session limit. */
export function nextExpiry(kind: LiveKind, startedAt: Date, now: Date): Date {
  const { idleMs, sessionMs } = LIVE_LIMITS[kind];
  return new Date(Math.min(now.getTime() + idleMs, startedAt.getTime() + sessionMs));
}
