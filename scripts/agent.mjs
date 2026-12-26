// Manages the sign-in of the coding agent. For the owner, from a development machine.
//
//   pnpm agent connect   sign in with ChatGPT in the browser, and store it encrypted
//   pnpm agent status    whether it works
//   pnpm agent off       the kill switch, which works right away
//   pnpm agent on
//   pnpm agent remove    delete the stored sign-in
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { CODEX_VERSION } from "../src/server/agent/codex-setup.ts";
import { agentContext, createVault, parseKeys } from "../src/server/crypto/vault.ts";

const ID = "codex";
// Taken before the app's own secrets are loaded. Codex does not need those.
const shell = { ...process.env };
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

/** Signs in with a new folder, so the sign-in of a Codex on this machine is not touched. */
function signIn() {
  const home = mkdtempSync(join(tmpdir(), "code-space-agent-"));
  try {
    writeFileSync(join(home, "config.toml"), 'cli_auth_credentials_store = "file"\n');
    const { status } = spawnSync(
      "pnpm",
      ["dlx", `@openai/codex@${CODEX_VERSION}`, "login", ...process.argv.slice(3)],
      { stdio: "inherit", env: { ...shell, CODEX_HOME: home } },
    );
    const file = join(home, "auth.json");
    if (status !== 0 || !existsSync(file)) throw new Error("The sign-in was not completed.");
    const credentials = readFileSync(file, "utf8");
    if (!JSON.parse(credentials).tokens?.refresh_token) {
      throw new Error("Sign in with ChatGPT, not with an API key.");
    }
    return credentials;
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

async function main(command) {
  // Checked first, so that a missing key does not waste a sign-in.
  const vault = createVault(parseKeys(process.env.ENCRYPTION_KEYS ?? ""));
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
  });
  const query = async (sql, values = []) => {
    await client.connect();
    try {
      return await client.query(sql, values);
    } finally {
      await client.end();
    }
  };

  switch (command) {
    case "connect": {
      const sealed = vault.encrypt(signIn(), agentContext(ID));
      await query(
        `insert into agent_connection (id, credentials) values ($1, $2)
         on conflict (id) do update set credentials = $2, enabled = true, expired = false,
           paused_until = null, locked_by = null, locked_until = null, updated_at = now()`,
        [ID, sealed],
      );
      console.log("Connected. The sign-in is stored encrypted, and the local copy is deleted.");
      return;
    }
    case "on":
    case "off": {
      const { rowCount } = await query("update agent_connection set enabled = $2 where id = $1", [
        ID,
        command === "on",
      ]);
      console.log(rowCount ? `The agent is ${command}.` : "The agent is not connected.");
      return;
    }
    case "remove":
      await query("delete from agent_connection where id = $1", [ID]);
      console.log("Removed. To end the session at OpenAI too, sign out of it in ChatGPT.");
      return;
    case "status": {
      const { rows } = await query(
        `select enabled, expired, paused_until > now() as paused, updated_at,
           (select count(*)::int from run where kind = 'agent' and status <> 'engine_error'
             and created_at > now() - interval '30 days') as uses
         from agent_connection where id = $1`,
        [ID],
      );
      if (!rows[0]) return console.log("Not connected.");
      const { enabled, expired, paused, updated_at, uses } = rows[0];
      const state = !enabled
        ? "switched off"
        : expired
          ? "signed out, so run `pnpm agent connect` again"
          : paused
            ? "waiting for the subscription's limit to reset"
            : "ready";
      console.log(`The agent is ${state}. Sign-in last renewed ${updated_at.toISOString()}.`);
      console.log(`Uses in the last 30 days: ${uses}`);
      return;
    }
    default:
      console.error("Usage: pnpm agent connect | status | on | off | remove");
      process.exitCode = 2;
  }
}

try {
  await main(process.argv[2]);
} catch (error) {
  // Only the message: a database error can carry the values of the query.
  console.error(error instanceof Error ? error.message : "Something went wrong.");
  process.exitCode = 1;
}
