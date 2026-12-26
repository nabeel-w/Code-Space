import { after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { env } from "@/env";
import { TEMPLATE_IDS } from "@/lib/templates";
import { ApiError, blocked, denied, readJson, withUser } from "@/server/api";
import { isEditablePath, previewFiles } from "@/server/previews/files";
import { settleExpired, startPreview } from "@/server/previews/previews";
import { vercelPreviewHost as host } from "@/server/previews/vercel-host";
import { store } from "@/server/store";
import { variablesFor } from "@/server/variables";

export const maxDuration = 60;

const input = z
  .object({ template: z.enum(TEMPLATE_IDS), files: previewFiles })
  .refine(
    ({ template, files }) => Object.keys(files).every((path) => isEditablePath(template, path)),
    {
      message: "Unsupported file path",
      path: ["files"],
    },
  );

export const POST = withUser(async (request, user) => {
  const { template, files } = await readJson(request, input, 512 * 1024);
  after(() => settleExpired({ db: db(), host }));
  const outcome = await startPreview({ db: db(), host, quota: env() }, user.id, template, {
    files,
    env: await variablesFor(store(), user.id),
  });

  switch (outcome.kind) {
    case "denied":
      throw denied(outcome.denial);
    case "blocked":
      throw blocked(outcome.findings);
    case "replaced":
      throw new ApiError(409, "A newer preview replaced this one.");
    case "unavailable":
      throw new ApiError(503, "The preview could not start. Try again in a moment.");
    case "started":
      return Response.json({ ...outcome.preview, findings: outcome.findings }, { status: 201 });
  }
});
