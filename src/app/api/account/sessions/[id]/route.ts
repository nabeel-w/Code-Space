import { db } from "@/db";
import { endSession } from "@/server/account";
import { ApiError, withUser } from "@/server/api";

/** Signs out one device. */
export const DELETE = withUser<RouteContext<"/api/account/sessions/[id]">>(
  async (_request, user, { params }) => {
    if (!(await endSession(db(), user.id, (await params).id))) {
      throw new ApiError(404, "That session has already ended.");
    }
    return new Response(null, { status: 204 });
  },
);
