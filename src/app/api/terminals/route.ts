import { appUrl, env } from "@/env";
import { withUser } from "@/server/api";
import { start } from "@/server/live/start";
import { terminalKey, terminalToken } from "@/server/live/terminal";
import { store } from "@/server/store";
import { variablesFor } from "@/server/variables";

export const maxDuration = 60;

/** Starts a terminal. The browser connects to it directly, using the token. */
export const POST = withUser(async (_request, user) => {
  const secret = env().BETTER_AUTH_SECRET;
  const variables = await variablesFor(store(), user.id);
  const { live } = await start(user.id, "terminal", (id) => ({
    kind: "terminal",
    key: terminalKey(secret, id),
    origin: new URL(appUrl()).origin,
    env: variables,
  }));
  return Response.json(
    { ...live, url: live.url.replace(/^http/, "ws"), token: terminalToken(secret, live.id) },
    { status: 201 },
  );
});
