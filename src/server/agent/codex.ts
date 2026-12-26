import "server-only";
import { Sandbox } from "@vercel/sandbox";
import { z } from "zod";
import { env } from "@/env";
import { CODEX_HOSTS, codexConfig } from "./codex-setup";
import { AGENT_LIMITS } from "./limits";
import { AgentError, agentReply, type AgentConversation, type AgentModel } from "./model";
import { INSTRUCTIONS } from "./prompt";

const DIR = "/vercel/agent";
const HOME = `${DIR}/home`;
const AUTH = `${HOME}/auth.json`;
const SCHEMA = `${DIR}/reply.json`;

const file = (path: string, content: string) => ({ path, content, mode: 0o600 });

/** Reads the events that `codex exec --json` prints, one per line. */
export function readEvents(output: string) {
  let thread: string | null = null;
  let text: string | null = null;
  let tokens = 0;
  let error: string | null = null;
  for (const line of output.split("\n")) {
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue; // Warnings are printed as plain text.
    }
    if (event.type === "thread.started") thread = event.thread_id;
    if (event.type === "item.completed" && event.item?.type === "agent_message") {
      text = event.item.text;
    }
    // Counts the whole conversation, not only this turn.
    if (event.type === "turn.completed")
      tokens = event.usage.input_tokens + event.usage.output_tokens;
    if (event.type === "turn.failed") error = String(event.error?.message ?? "Unknown error");
  }
  return { thread, text, tokens, error };
}

export function toAgentError(message: string): AgentError {
  const problem = /usage limit/i.test(message)
    ? "limit"
    : /sign in again|log ?in again|not logged in/i.test(message)
      ? "expired"
      : "failed";
  return new AgentError(problem, message);
}

function parseReply(text: string | null) {
  try {
    return agentReply.parse(JSON.parse(text ?? ""));
  } catch (cause) {
    throw new AgentError("failed", "The model's answer does not have the expected shape.", {
      cause,
    });
  }
}

/**
 * Codex, signed in with ChatGPT. It runs in a microVM of its own that never runs any
 * user's code, can only reach OpenAI, and is deleted afterwards.
 */
export const codex: AgentModel = {
  async open(credentials): Promise<AgentConversation> {
    const { SANDBOX_AGENT_SNAPSHOT_ID, SANDBOX_REGION } = env();
    if (!SANDBOX_AGENT_SNAPSHOT_ID) {
      throw new AgentError("failed", "SANDBOX_AGENT_SNAPSHOT_ID is not set.");
    }
    const started = Date.now();
    let sandbox: Sandbox;
    try {
      sandbox = await Sandbox.create({
        source: { type: "snapshot", snapshotId: SANDBOX_AGENT_SNAPSHOT_ID },
        region: SANDBOX_REGION,
        resources: { vcpus: AGENT_LIMITS.vcpus },
        timeout: AGENT_LIMITS.sandboxMs,
        networkPolicy: { allow: CODEX_HOSTS },
        persistent: false,
        tags: { app: "code-space", kind: "agent" },
      });
    } catch (cause) {
      throw new AgentError("failed", "Could not start the agent's sandbox.", { cause });
    }

    const close = async () => {
      const { activeCpuDurationMs, networkTransfer } = await sandbox.stop();
      return {
        cpuMs: Math.round(activeCpuDurationMs ?? 0),
        networkBytes: (networkTransfer?.ingress ?? 0) + (networkTransfer?.egress ?? 0),
        sandboxMs: Date.now() - started,
      };
    };

    try {
      await sandbox.writeFiles([
        file(AUTH, credentials),
        file(`${HOME}/config.toml`, codexConfig(`${DIR}/instructions.md`)),
        file(`${DIR}/instructions.md`, INSTRUCTIONS),
        file(SCHEMA, JSON.stringify(z.toJSONSchema(agentReply))),
        file(`${DIR}/work/.keep`, ""),
      ]);
    } catch (cause) {
      await close().catch(() => {});
      throw new AgentError("failed", "Could not prepare the agent's sandbox.", { cause });
    }

    let thread: string | null = null;
    return {
      async ask(prompt) {
        // Vercel keeps command arguments, so the prompt travels in a file instead.
        await sandbox.writeFiles([file(`${DIR}/prompt.txt`, prompt)]);
        const command = await sandbox.runCommand({
          cmd: "bash",
          args: [
            "-c",
            'exec codex exec "$@" - < ../prompt.txt',
            "codex",
            ...(thread ? ["resume"] : []),
            "--strict-config",
            "--json",
            "--skip-git-repo-check",
            "--output-schema",
            SCHEMA,
            ...(thread ? [thread] : []),
          ],
          cwd: `${DIR}/work`,
          env: { CODEX_HOME: HOME },
          timeoutMs: AGENT_LIMITS.turnMs,
        });
        const events = readEvents(await command.stdout());
        if (events.error) throw toAgentError(events.error);
        if (command.exitCode !== 0) {
          const reason = (await command.stderr()).slice(-2_000);
          throw toAgentError(`Codex stopped with code ${command.exitCode}: ${reason}`);
        }
        thread ??= events.thread;
        return { reply: parseReply(events.text), tokens: events.tokens };
      },
      async credentials() {
        const content = await sandbox.readFileToBuffer({ path: AUTH });
        if (!content) throw new AgentError("failed", "Codex removed its credentials.");
        return content.toString("utf8");
      },
      close,
    };
  },
};
