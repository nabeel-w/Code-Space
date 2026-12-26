import { db } from "@/db";
import { ApiError, readJson, withUser } from "@/server/api";
import { createSnippet, listSnippets, MAX_SNIPPETS, snippetInput } from "@/server/snippets";

export const GET = withUser(async (_request, user) =>
  Response.json({ snippets: await listSnippets(db(), user.id) }),
);

export const POST = withUser(async (request, user) => {
  const snippet = await createSnippet(db(), user.id, await readJson(request, snippetInput));
  if (!snippet) {
    throw new ApiError(409, `You can save up to ${MAX_SNIPPETS} snippets. Delete one first.`);
  }
  return Response.json({ snippet }, { status: 201 });
});
