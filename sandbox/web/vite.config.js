import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    // Reached through the sandbox's own https domain.
    allowedHosts: true,
    hmr: { protocol: "wss", clientPort: 443 },
    // File events are not reliable for files written from outside the microVM.
    watch: { usePolling: true, interval: 300 },
  },
  optimizeDeps: {
    include: [
      "react",
      "react/jsx-dev-runtime",
      "react-dom/client",
      "@tanstack/react-query",
      "@tanstack/react-router",
    ],
  },
});
