import { z } from "zod";
import { db } from "@/db";
import { ApiError, withUser } from "@/server/api";
import { touchPreview } from "@/server/previews/previews";
import { vercelPreviewHost as host } from "@/server/previews/vercel-host";

/** Keeps a preview running while its page is open. */
export const POST = withUser<RouteContext<"/api/previews/[id]/heartbeat">>(
  async (_request, user, { params }) => {
    const id = z.uuid().safeParse((await params).id);
    const expiresAt = id.success ? await touchPreview({ db: db(), host }, user.id, id.data) : null;
    if (!expiresAt) throw new ApiError(410, "This preview has ended.", { reason: "ended" });
    return Response.json({ expiresAt });
  },
);
