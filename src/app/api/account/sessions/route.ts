import { db } from "@/db";
import { endOtherSessions } from "@/server/account";
import { withUser } from "@/server/api";
import { currentSession } from "@/server/auth";

/** Signs out every other device. */
export const DELETE = withUser(async (_request, user) => {
  await endOtherSessions(db(), user.id, (await currentSession())!.session.id);
  return new Response(null, { status: 204 });
});
