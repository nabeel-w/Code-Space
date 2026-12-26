export const LIMITS = {
  codeBytes: 64 * 1024,
  stdinBytes: 64 * 1024,
  args: 32,
  argLength: 1024,
  compileMs: 20_000,
  runMs: 10_000,
  /** Combined stdout and stderr. */
  outputBytes: 64 * 1024,
  vcpus: 1,
  /** Hard stop for the microVM, in case the app never gets to dispose of it. */
  sandboxMs: 60_000,
} as const;
