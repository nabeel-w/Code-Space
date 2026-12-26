import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests that start real sandboxes and use up the plan's allowance, so they are
// not part of `pnpm test`. Run them after changing the engine or the snapshot.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./src/test/empty.ts", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.sandbox.ts"],
    testTimeout: 60_000,
    maxConcurrency: 4,
  },
});
