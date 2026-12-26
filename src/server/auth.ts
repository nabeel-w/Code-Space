import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { cache } from "react";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { env } from "@/env";

function createAuth() {
  const { APP_URL, BETTER_AUTH_SECRET } = env();
  // A preview deployment answers on both a deployment URL and a branch URL.
  const vercelHosts = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter(Boolean);

  return betterAuth({
    baseURL: APP_URL,
    secret: BETTER_AUTH_SECRET,
    trustedOrigins: vercelHosts.map((host) => `https://${host}`),
    database: drizzleAdapter(db(), { provider: "pg", schema }),
    emailAndPassword: { enabled: true, minPasswordLength: 10, autoSignIn: true },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    rateLimit: {
      enabled: process.env.NODE_ENV === "production",
      // Serverless instances do not share memory, so counts live in Postgres.
      storage: "database",
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/sign-up/email": { window: 60 * 60, max: 5 },
      },
    },
    advanced: {
      ipAddress: {
        // Vercel sets this header itself, so a client cannot spoof it.
        ipAddressHeaders: [process.env.VERCEL ? "x-vercel-forwarded-for" : "x-forwarded-for"],
      },
    },
    plugins: [nextCookies()],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

export function auth() {
  return (instance ??= createAuth());
}

/** The signed-in user, or null. Cached for the length of one request. */
export const currentUser = cache(async () => {
  // Read the headers first: it marks the page as dynamic, so builds never need auth secrets.
  const requestHeaders = await headers();
  const session = await auth().api.getSession({ headers: requestHeaders });
  return session?.user ?? null;
});
