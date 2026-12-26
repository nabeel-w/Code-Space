/** @type {import("next").NextConfig} */
module.exports = {
  // Reached through the sandbox's own https domain.
  allowedDevOrigins: ["*.vercel.run"],
  devIndicators: false,
  // Both would write AGENTS.md into the project, which the dev server cannot do here.
  agentRules: false,
  experimental: { agentUpgrade: false },
};
