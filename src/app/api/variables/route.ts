import { withUser } from "@/server/api";
import { store } from "@/server/store";
import { listVariables } from "@/server/variables";

export const GET = withUser(async (_request, user) =>
  Response.json({ variables: await listVariables(store(), user.id) }),
);
