import { z } from "zod";
import { db } from "@/db";
import { ApiError, withUser } from "@/server/api";
import { touchLive } from "@/server/live/sandboxes";
import { vercelLiveHost as host } from "@/server/live/vercel-host";

/** Keeps a preview or terminal running while its page is open. */
export const POST = withUser<RouteContext<"/api/sandboxes/[id]/heartbeat">>(
  async (_request, user, { params }) => {
    const id = z.uuid().safeParse((await params).id);
    const expiresAt = id.success ? await touchLive({ db: db(), host }, user.id, id.data) : null;
    if (!expiresAt) throw new ApiError(410, "This sandbox has ended.", { reason: "ended" });
    return Response.json({ expiresAt });
  },
);
