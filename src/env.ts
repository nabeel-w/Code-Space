import { z } from "zod";
import { parseKeys } from "./server/crypto/vault";

const schema = z
  .object({
    /** Public origin of the app. Defaults to the deployment URL on Vercel. */
    APP_URL: z.url(),
    /** Postgres connection string. Use the pooled one on serverless hosts. */
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    /** Signs session cookies. */
    BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
    /** Turns on "Continue with Google". Without both, it stays off. */
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    /** Encrypts users' code and variables. See .env.example. */
    ENCRYPTION_KEYS: z.string().superRefine((value, context) => {
      try {
        parseKeys(value);
      } catch (error) {
        context.addIssue({ code: "custom", message: (error as Error).message });
      }
    }),
    /** Snapshot with the compilers installed. Created by `pnpm sandbox:snapshot`. */
    SANDBOX_SNAPSHOT_ID: z.string().optional(),
    /** Snapshot with the preview projects installed. Created by the same script. */
    SANDBOX_PREVIEW_SNAPSHOT_ID: z.string().optional(),
    /** Must be the region the snapshots were created in. */
    SANDBOX_REGION: z.string().default("fra1"),
    /** Allowance per user, reset at midnight UTC. A snippet costs 1, a preview 10. */
    DAILY_CREDITS: z.coerce.number().int().min(0).default(50),
    RUNS_PER_MINUTE: z.coerce.number().int().min(1).default(6),
    /** Snapshot with Codex installed, for the coding agent. Without it, the agent is off. */
    SANDBOX_AGENT_SNAPSHOT_ID: z.string().optional(),
    /** Uses of the coding agent: per user until midnight UTC, and for the whole site in 30 days. */
    AGENT_DAILY_USES: z.coerce.number().int().min(0).default(3),
    AGENT_MONTHLY_USES: z.coerce.number().int().min(0).default(300),
    /** The provider plan's monthly allowance, shared by all users. Defaults to Vercel Hobby. */
    BUDGET_CPU_HOURS: z.coerce.number().positive().default(5),
    BUDGET_MEMORY_GB_HOURS: z.coerce.number().positive().default(420),
    BUDGET_SANDBOXES: z.coerce.number().positive().default(5000),
  })
  .transform((env) => {
    if (!env.GOOGLE_CLIENT_ID === !env.GOOGLE_CLIENT_SECRET) return env;
    // Optional, so a mistake here must not take the whole app down.
    console.error("Google sign-in is off: set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.");
    return { ...env, GOOGLE_CLIENT_ID: undefined, GOOGLE_CLIENT_SECRET: undefined };
  });

export type Env = z.infer<typeof schema>;
type Source = Record<string, string | undefined>;

/** The app's public origin. Needs no secrets, so it is safe to call at build time. */
export function appUrl(source: Source = process.env): string {
  if (source.APP_URL) return source.APP_URL;
  const host =
    source.VERCEL_ENV === "production" ? source.VERCEL_PROJECT_PRODUCTION_URL : source.VERCEL_URL;
  return host ? `https://${host}` : "http://localhost:3000";
}

export function parseEnv(source: Source): Env {
  const result = schema.safeParse({ ...source, APP_URL: appUrl(source) });
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

let cached: Env | undefined;

/** Server only. Read on first use, so a build does not need runtime secrets. */
export function env(): Env {
  return (cached ??= parseEnv(process.env));
}
