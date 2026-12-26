import { z } from "zod";

const schema = z.object({
  /** Public origin of the app, used for absolute URLs. */
  APP_URL: z.url().default("http://localhost:3000"),
});

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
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
