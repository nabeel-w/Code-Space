import { z } from "zod";
import { TEMPLATE_IDS } from "@/lib/templates";
import { readJson, withUser } from "@/server/api";
import { isEditablePath, previewFiles } from "@/server/live/files";
import { start } from "@/server/live/start";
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
  const env = await variablesFor(store(), user.id);
  const { live, findings } = await start(
    user.id,
    "preview",
    () => ({ kind: "preview", template, files, env }),
    { template, files },
  );
  return Response.json({ ...live, findings }, { status: 201 });
});
