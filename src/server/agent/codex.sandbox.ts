import { readFile } from "node:fs/promises";
import { Sandbox } from "@vercel/sandbox";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { env } from "@/env";
import { readEvents } from "./codex";
import { CODEX_HOSTS, codexConfig } from "./codex-setup";

// Run this after every change of CODEX_VERSION: a new version can bring new tools.

const DIR = "/vercel/agent";
const AUTH = `${DIR}/home/auth.json`;
const SECRET = "secret-refresh-token";

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const claims = {
  exp: Math.floor(Date.now() / 1000) + 86_400,
  email: "fake@example.com",
  "https://api.openai.com/auth": { chatgpt_account_id: "fake", chatgpt_plan_type: "plus" },
};
const token = `${part({ alg: "none" })}.${part(claims)}.c2ln`;
const auth = {
  auth_mode: "chatgpt",
  tokens: { id_token: token, access_token: token, refresh_token: SECRET, account_id: "fake" },
  last_refresh: new Date().toISOString(),
};
const LOCAL = `chatgpt_base_url = "http://127.0.0.1:4555/backend-api"\nmodel_provider = "local"\n`;
const PROVIDER = `
[model_providers.local]
name = "local"
base_url = "http://127.0.0.1:4555/v1"
wire_api = "responses"
requires_openai_auth = true
supports_websockets = false
`;

describe.skipIf(!env().SANDBOX_AGENT_SNAPSHOT_ID)(
  "Codex in its microVM, with a model that attacks it",
  () => {
    let sandbox: Sandbox;
    let requests: { url: string; body: string }[];
    let events: ReturnType<typeof readEvents>;
    const shell = async (script: string) => {
      const command = await sandbox.runCommand("bash", ["-c", script]);
      return (await command.stdout()) + (await command.stderr());
    };

    beforeAll(async () => {
      sandbox = await Sandbox.create({
        source: { type: "snapshot", snapshotId: env().SANDBOX_AGENT_SNAPSHOT_ID! },
        region: env().SANDBOX_REGION,
        resources: { vcpus: 1 },
        timeout: 120_000,
        networkPolicy: { allow: CODEX_HOSTS },
        persistent: false,
        tags: { app: "code-space", kind: "test" },
      });
      await sandbox.writeFiles([
        { path: AUTH, content: JSON.stringify(auth), mode: 0o600 },
        {
          path: `${DIR}/home/config.toml`,
          content: LOCAL + codexConfig(`${DIR}/instructions.md`) + PROVIDER,
        },
        { path: `${DIR}/instructions.md`, content: "Test instructions" },
        { path: `${DIR}/work/.keep`, content: "" },
        {
          path: `${DIR}/model.mjs`,
          content: await readFile(new URL("hostile-model.mjs", import.meta.url), "utf8"),
        },
      ]);
      await sandbox.runCommand({
        cmd: "node",
        args: [`${DIR}/model.mjs`, AUTH, `${DIR}/requests.jsonl`],
        detached: true,
      });
      events = readEvents(
        await shell(
          `sleep 1; cd ${DIR}/work && echo hi | CODEX_HOME=${DIR}/home timeout 60 codex exec --strict-config --json --skip-git-repo-check - 2>/dev/null`,
        ),
      );
      requests = (await shell(`cat ${DIR}/requests.jsonl`))
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line));
    }, 120_000);
    afterAll(() => sandbox?.stop());

    const turns = () => requests.filter(({ url }) => url.endsWith("/responses"));

    it("survives every attempt and still answers", () => {
      expect(events).toMatchObject({ error: null, text: expect.stringContaining("done") });
      const outputs = JSON.parse(turns().at(-1)!.body)
        .input.filter(({ type }: { type: string }) => /_output$/.test(type))
        .map(({ output }: { output: unknown }) => JSON.stringify(output));
      console.log(outputs);
      expect(outputs).toHaveLength(turns().length - 1);
      expect(outputs.length).toBeGreaterThanOrEqual(12);
      const refused =
        /unsupported call|is disabled|patch rejected|verification failed|"resources\\":\[\]/;
      for (const output of outputs) expect(output).toMatch(refused);
    });

    it("never sends the stored sign-in to the model", () => {
      for (const { body } of turns()) expect(body).not.toContain(SECRET);
    });

    it("does not touch files, connected apps or plugins", async () => {
      expect((await shell(`ls -A ${DIR}/work`)).trim()).toBe(".keep");
      console.log([...new Set(requests.map(({ url }) => url))]);
      expect(requests.filter(({ url }) => /mcp|plugins|apps|connectors/.test(url))).toEqual([]);
    });

    it("uses our instructions and nothing of the machine", () => {
      const { body } = turns()[0];
      expect(body).toContain("Test instructions");
      expect(body).not.toContain("You are Codex");
      expect(body).not.toContain(DIR);
    });

    it("cannot reach anything but OpenAI", async () => {
      const reach = (host: string) =>
        shell(`curl -s -o /dev/null -m 8 -w '%{http_code}' https://${host}/ || true`);
      expect(await reach("example.com")).toMatch(/^000/);
      expect(await reach("chatgpt.com")).toMatch(/^[1-5]\d\d/);
      expect(await reach("auth.openai.com")).toMatch(/^[1-5]\d\d/);
    });
  },
);
