import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { after } from "next/server";
import { cache } from "react";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { env } from "@/env";
import { forgetUser, purgeOld } from "./account";

/** Names come from a form or from Google. They are shown in the app, so keep them short. */
const tidyName = <User extends { name?: string }>(user: User) =>
  user.name === undefined ? user : { ...user, name: user.name.trim().slice(0, 80) || "User" };

/** Only who someone is matters here, so Google's tokens are never stored. */
const withoutTokens = <Account extends object>(account: Account) => ({
  data: { ...account, accessToken: null, refreshToken: null, idToken: null },
});

function createAuth() {
  const { APP_URL, BETTER_AUTH_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = env();
  // A preview deployment answers on both a deployment URL and a branch URL.
  const vercelHosts = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter(Boolean);

  return betterAuth({
    baseURL: APP_URL,
    secret: BETTER_AUTH_SECRET,
    trustedOrigins: vercelHosts.map((host) => `https://${host}`),
    database: drizzleAdapter(db(), { provider: "pg", schema }),
    emailAndPassword: { enabled: true, minPasswordLength: 10, autoSignIn: true },
    socialProviders: GOOGLE_CLIENT_ID
      ? {
          google: {
            clientId: GOOGLE_CLIENT_ID,
            clientSecret: GOOGLE_CLIENT_SECRET!,
            prompt: "select_account",
          },
        }
      : {},
    account: {
      // Anyone can register with an email they do not own, because it is not verified. If Google
      // sign-ins joined such an account, whoever made it would get into the real owner's.
      // People can still connect Google themselves, in their settings.
      accountLinking: { requireLocalEmailVerified: true, allowDifferentEmails: false },
      updateAccountOnSignIn: false,
    },
    user: {
      deleteUser: {
        enabled: true,
        beforeDelete: async ({ id }) => {
          const { vercelLiveHost } = await import("./live/vercel-host");
          await forgetUser({ db: db(), host: vercelLiveHost }, id);
        },
      },
    },
    databaseHooks: {
      user: {
        // The picture is not used, so its address is not stored.
        create: { before: async (user) => ({ data: { ...tidyName(user), image: null } }) },
        update: { before: async (user) => ({ data: tidyName(user) }) },
      },
      account: {
        create: { before: async (account) => withoutTokens(account) },
        update: { before: async (account) => withoutTokens(account) },
      },
      session: { create: { after: async () => after(() => purgeOld(db())) } },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      // How exact "last used" is in the list of sessions.
      updateAge: 60 * 60,
      // An account can be deleted without a password only this soon after signing in.
      freshAge: 60 * 10,
    },
    // Shows the reason, for example when signing in with Google took too long.
    onAPIError: { errorURL: `${APP_URL}/login` },
    // It returns session tokens to the browser. The settings page has its own list.
    disabledPaths: ["/list-sessions"],
    rateLimit: {
      enabled: process.env.NODE_ENV === "production",
      // Serverless instances do not share memory, so counts live in Postgres.
      storage: "database",
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/sign-up/email": { window: 60 * 60, max: 5 },
        "/change-password": { window: 60, max: 5 },
        "/delete-user": { window: 60, max: 5 },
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

/** The session and its user, or null. Cached for the length of one request. */
export const currentSession = cache(async () => {
  // Read the headers first: it marks the page as dynamic, so builds never need auth secrets.
  const requestHeaders = await headers();
  return auth().api.getSession({ headers: requestHeaders });
});

export const currentUser = async () => (await currentSession())?.user ?? null;
