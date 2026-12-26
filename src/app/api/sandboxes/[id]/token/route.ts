import { z } from "zod";
import { db } from "@/db";
import { env } from "@/env";
import { ApiError, withUser } from "@/server/api";
import { isLive } from "@/server/live/sandboxes";
import { terminalToken } from "@/server/live/terminal";

/** A new token for reconnecting to a running terminal. Each one works once. */
export const POST = withUser<RouteContext<"/api/sandboxes/[id]/token">>(
  async (_request, user, { params }) => {
    const id = z.uuid().safeParse((await params).id);
    if (!id.success || !(await isLive(db(), user.id, id.data, "terminal"))) {
      throw new ApiError(410, "This sandbox has ended.", { reason: "ended" });
    }
    return Response.json({ token: terminalToken(env().BETTER_AUTH_SECRET, id.data) });
  },
);
