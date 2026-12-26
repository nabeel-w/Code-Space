import { ApiError, readJson, withUser } from "@/server/api";
import { createSnippet, listSnippets, MAX_SNIPPETS, snippetInput } from "@/server/snippets";
import { store } from "@/server/store";

export const GET = withUser(async (_request, user) =>
  Response.json({ snippets: await listSnippets(store(), user.id) }),
);

export const POST = withUser(async (request, user) => {
  const snippet = await createSnippet(
    store(),
    user.id,
    await readJson(request, snippetInput, 512 * 1024),
  );
  if (!snippet) {
    throw new ApiError(409, `You can save up to ${MAX_SNIPPETS} snippets. Delete one first.`);
  }
  return Response.json({ snippet }, { status: 201 });
});
