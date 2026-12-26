import { db } from "@/db";
import { ApiError, readJson, withUser } from "@/server/api";
import { deleteSnippet, getSnippet, snippetPatch, updateSnippet } from "@/server/snippets";

type Context = RouteContext<"/api/snippets/[id]">;

const notFound = () => new ApiError(404, "Snippet not found.");

export const GET = withUser<Context>(async (_request, user, { params }) => {
  const snippet = await getSnippet(db(), user.id, (await params).id);
  if (!snippet) throw notFound();
  return Response.json({ snippet });
});

export const PATCH = withUser<Context>(async (request, user, { params }) => {
  const patch = await readJson(request, snippetPatch);
  const snippet = await updateSnippet(db(), user.id, (await params).id, patch);
  if (!snippet) throw notFound();
  return Response.json({ snippet });
});

export const DELETE = withUser<Context>(async (_request, user, { params }) => {
  if (!(await deleteSnippet(db(), user.id, (await params).id))) throw notFound();
  return new Response(null, { status: 204 });
});
