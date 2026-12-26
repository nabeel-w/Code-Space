export const PREVIEW_LIMITS = {
  vcpus: 2,
  /** Longest a preview can live. */
  sessionMs: 10 * 60_000,
  /** Stops this long after the last heartbeat or edit. */
  idleMs: 3 * 60_000,
  /** How long to wait for the dev server to answer. */
  readyMs: 30_000,
  /** Edits per preview. */
  writes: 400,
  files: 20,
  totalBytes: 256 * 1024,
} as const;

/** The new expiry after activity: a few minutes from now, but never past the session limit. */
export function nextExpiry(startedAt: Date, now: Date): Date {
  return new Date(
    Math.min(now.getTime() + PREVIEW_LIMITS.idleMs, startedAt.getTime() + PREVIEW_LIMITS.sessionMs),
  );
}
