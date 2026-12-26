import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Uploaded into each sandbox at run time, so it must ship with the server build.
  outputFileTracingIncludes: {
    "/api/run": ["./src/server/engine/driver.mjs"],
    "/api/previews": ["./src/server/live/guard.mjs"],
    "/api/terminals": ["./src/server/live/guard.mjs"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
