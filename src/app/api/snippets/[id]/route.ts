import { ApiError, readJson, withUser } from "@/server/api";
import {
  checkFiles,
  deleteSnippet,
  getSnippet,
  snippetPatch,
  updateSnippet,
} from "@/server/snippets";
import { store } from "@/server/store";

type Context = RouteContext<"/api/snippets/[id]">;

const notFound = () => new ApiError(404, "Snippet not found.");

export const GET = withUser<Context>(async (_request, user, { params }) => {
  const snippet = await getSnippet(store(), user.id, (await params).id);
  if (!snippet) throw notFound();
  return Response.json({ snippet });
});

export const PATCH = withUser<Context>(async (request, user, { params }) => {
  const patch = await readJson(request, snippetPatch, 512 * 1024);
  const { id } = await params;
  const existing = await getSnippet(store(), user.id, id);
  if (!existing) throw notFound();
  const problem = patch.files && checkFiles(existing.language, patch.files);
  if (problem) throw new ApiError(400, `files: ${problem}`);
  const snippet = await updateSnippet(store(), user.id, id, patch);
  if (!snippet) throw notFound();
  return Response.json({ snippet });
});

export const DELETE = withUser<Context>(async (_request, user, { params }) => {
  if (!(await deleteSnippet(store(), user.id, (await params).id))) throw notFound();
  return new Response(null, { status: 204 });
});
