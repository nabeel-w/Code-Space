import { z } from "zod";
import { getTemplate, type TemplateId } from "@/lib/templates";
import { PREVIEW_LIMITS } from "./limits";

const EXTENSION = /\.(?:tsx?|jsx?|css|json|svg)$/;
// Letters, digits and the characters Next.js uses in route folders. No leading dots, so never "..".
const SEGMENT = /^[A-Za-z0-9_@([][A-Za-z0-9_\-.()[\]]{0,63}$/;

/** Source files only: configuration and node_modules stay as they are in the image. */
export function isEditablePath(template: TemplateId, path: string): boolean {
  const root = getTemplate(template).project === "web" ? "src" : "app";
  const [first, ...rest] = path.split("/");
  return (
    first === root &&
    rest.length > 0 &&
    rest.length <= 8 &&
    rest.every((segment) => SEGMENT.test(segment)) &&
    EXTENSION.test(path)
  );
}

export const previewFiles = z
  .record(z.string(), z.string())
  .refine((files) => Object.keys(files).length > 0, "Send at least one file")
  .refine(
    (files) => Object.keys(files).length <= PREVIEW_LIMITS.files,
    `Send at most ${PREVIEW_LIMITS.files} files`,
  )
  .refine(
    (files) =>
      Object.values(files).reduce((total, code) => total + Buffer.byteLength(code), 0) <=
      PREVIEW_LIMITS.totalBytes,
    `Files must total at most ${PREVIEW_LIMITS.totalBytes / 1024} KB`,
  );
