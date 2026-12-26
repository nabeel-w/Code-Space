import { z } from "zod";
import { FILE_LIMITS } from "./limits";

export const previewFiles = z
  .record(z.string(), z.string())
  .refine((files) => Object.keys(files).length > 0, "Send at least one file")
  .refine(
    (files) => Object.keys(files).length <= FILE_LIMITS.files,
    `Send at most ${FILE_LIMITS.files} files`,
  )
  .refine(
    (files) =>
      Object.values(files).reduce((total, code) => total + Buffer.byteLength(code), 0) <=
      FILE_LIMITS.totalBytes,
    `Files must total at most ${FILE_LIMITS.totalBytes / 1024} KB`,
  );
