import type { NextConfig } from "next";

// Previews and terminals run on their own subdomains of this host.
const SANDBOXES = "*.vercel.run";

const SECURITY_HEADERS = {
  "Content-Security-Policy": [
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    `frame-src https://${SANDBOXES}`,
    `connect-src 'self' https://${SANDBOXES} wss://${SANDBOXES}`,
  ].join("; "),
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
};

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // A folder with only what the server needs, for the Docker image.
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  headers: async () => [
    {
      source: "/:path*",
      headers: Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })),
    },
  ],
  // The usage page became part of the profile.
  redirects: async () => [{ source: "/usage", destination: "/profile", permanent: true }],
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
