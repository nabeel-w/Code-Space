import "server-only";
import { after } from "next/server";
import { db } from "@/db";
import type { LiveKind } from "@/db/schema";
import { env } from "@/env";
import { ApiError, blocked, denied } from "../api";
import { settleExpired, startLive } from "./sandboxes";
import { vercelLiveHost as host } from "./vercel-host";

type Rest<Kind extends LiveKind> =
  Parameters<typeof startLive<Kind>> extends [unknown, ...infer Others] ? Others : never;

/** Starts a live sandbox for a route, and turns every refusal into an API error. */
export async function start<Kind extends LiveKind>(...rest: Rest<Kind>) {
  after(() => settleExpired({ db: db(), host }));
  const outcome = await startLive<Kind>({ db: db(), host, quota: env() }, ...rest);
  switch (outcome.kind) {
    case "denied":
      throw denied(outcome.denial);
    case "blocked":
      throw blocked(outcome.findings);
    case "replaced":
      throw new ApiError(409, "A newer one replaced this.");
    case "unavailable":
      throw new ApiError(503, "The sandbox could not start. Try again in a moment.");
    case "started":
      return outcome;
  }
}
