/** Used by `pnpm agent connect` and by the image, so both speak the same version. */
export const CODEX_VERSION = "0.180.0";

/** The only addresses its microVM can reach. */
export const CODEX_HOSTS = ["chatgpt.com", "auth.openai.com"];

/**
 * Codex is a coding agent with a shell, connected apps and more. Here it must only answer,
 * because its prompts come from strangers and it is signed in to the owner's account.
 * `--strict-config` makes an unknown key an error, so a new version cannot quietly drop one.
 * codex.sandbox.ts checks that nothing is left to call.
 */
const OFF = [
  "apps",
  "auth_elicitation",
  "browser_use",
  "browser_use_external",
  "browser_use_full_cdp_access",
  "code_mode_host",
  "computer_use",
  "goals",
  "hooks",
  "image_generation",
  "in_app_browser",
  "memories",
  "multi_agent_v2",
  "plugins",
  "remote_plugin",
  "shell_snapshot",
  "shell_tool",
  "skill_mcp_dependency_install",
  "sleep_tool",
  "statsig_gates",
  "tool_suggest",
  "unified_exec",
  "view_image",
  "workspace_dependencies",
];

export const codexConfig = (instructionsPath: string) => `
model_instructions_file = "${instructionsPath}"
include_permissions_instructions = false
include_environment_context = false
include_apps_instructions = false
project_doc_max_bytes = 0
cli_auth_credentials_store = "file"
approval_policy = "never"
sandbox_mode = "read-only"
web_search = "disabled"

[agents]
enabled = false

[analytics]
enabled = false

[history]
persistence = "none"

[skills]
include_instructions = false

[skills.bundled]
enabled = false

[features]
${OFF.map((feature) => `${feature} = false`).join("\n")}
`;
