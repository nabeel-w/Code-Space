import { db } from "@/db";
import { env } from "@/env";
import { withUser } from "@/server/api";
import { getUsage } from "@/server/usage";

export const GET = withUser(async (_request, user) =>
  Response.json(await getUsage(db(), user.id, env().DAILY_CREDITS)),
);
