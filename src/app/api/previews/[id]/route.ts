import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { preview } from "@/db/schema";
import { ApiError, blocked, readJson, withUser } from "@/server/api";
import { isEditablePath, previewFiles } from "@/server/previews/files";
import { stopPreview, writePreview } from "@/server/previews/previews";
import { vercelPreviewHost as host } from "@/server/previews/vercel-host";

type Context = RouteContext<"/api/previews/[id]">;

const input = z.object({ files: previewFiles });
const gone = () => new ApiError(410, "This preview has ended.", { reason: "ended" });

async function previewId({ params }: Context): Promise<string> {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) throw gone();
  return id.data;
}

/** Updates files in a running preview. */
export const PATCH = withUser<Context>(async (request, user, context) => {
  const id = await previewId(context);
  const { files } = await readJson(request, input, 512 * 1024);
  const [row] = await db()
    .select({ template: preview.template })
    .from(preview)
    .where(and(eq(preview.id, id), eq(preview.userId, user.id)));
  if (!row) throw gone();
  if (!Object.keys(files).every((path) => isEditablePath(row.template, path))) {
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
  if (!(await stopPreview({ db: db(), host }, user.id, await previewId(context)))) throw gone();
  return new Response(null, { status: 204 });
});
