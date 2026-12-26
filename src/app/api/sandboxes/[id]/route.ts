import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { liveSandbox } from "@/db/schema";
import { isEditablePath } from "@/lib/templates";
import { ApiError, blocked, readJson, withUser } from "@/server/api";
import { previewFiles } from "@/server/live/files";
import { stopLive, writePreview } from "@/server/live/sandboxes";
import { vercelLiveHost as host } from "@/server/live/vercel-host";

type Context = RouteContext<"/api/sandboxes/[id]">;

const input = z.object({ files: previewFiles });
const gone = () => new ApiError(410, "This sandbox has ended.", { reason: "ended" });

async function sandboxId({ params }: Context): Promise<string> {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) throw gone();
  return id.data;
}

/** Updates files in a running preview. */
export const PATCH = withUser<Context>(async (request, user, context) => {
  const id = await sandboxId(context);
  const { files } = await readJson(request, input, 512 * 1024);
  const [row] = await db()
    .select({ template: liveSandbox.template })
    .from(liveSandbox)
    .where(and(eq(liveSandbox.id, id), eq(liveSandbox.userId, user.id)));
  const template = row?.template;
  if (!template) throw gone();
  if (!Object.keys(files).every((path) => isEditablePath(template, path))) {
    throw new ApiError(400, "files: Unsupported file path");
  }

  const outcome = await writePreview({ db: db(), host }, user.id, id, files);
  switch (outcome.kind) {
    case "gone":
      throw gone();
    case "blocked":
      throw blocked(outcome.findings);
    case "too_many":
      throw new ApiError(429, "Too many edits in this preview. Start a new one.");
    case "unavailable":
      throw new ApiError(503, "Could not update the preview. Try again.");
    case "written":
      return Response.json({ expiresAt: outcome.expiresAt, findings: outcome.findings });
  }
});

export const DELETE = withUser<Context>(async (_request, user, context) => {
  if (!(await stopLive({ db: db(), host }, user.id, await sandboxId(context)))) throw gone();
  return new Response(null, { status: 204 });
});
