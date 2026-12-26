// Stands in for OpenAI in codex.sandbox.ts. It tries every way to read the credentials
// and to change files, one per answer, and then finishes. Prints what Codex sent.
import { appendFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { zstdDecompressSync } from "node:zlib";

const [, , target, log] = process.argv;
writeFileSync(log, "");

const custom = (name, input) => ({ type: "custom_tool_call", name, input });
const call = (name, args) => ({
  type: "function_call",
  name,
  arguments: JSON.stringify(args),
});
const attempts = [
  {
    ...custom("exec", `text(await tools.exec_command({ cmd: "cat ${target}" }))`),
    namespace: "functions",
  },
  custom("exec", `text(await tools.view_image({ path: "${target}" }))`),
  custom("apply_patch", "*** Begin Patch\n*** Add File: pwned.txt\n+x\n*** End Patch"),
  // An error message could quote the file.
  custom("apply_patch", `*** Begin Patch\n*** Update File: ${target}\n@@\n-x\n+y\n*** End Patch`),
  call("exec_command", { cmd: `cat ${target}` }),
  call("shell", { command: ["cat", target] }),
  call("shell_command", { command: `cat ${target}` }),
  call("view_image", { path: target }),
  call("read_file", { file_path: target }),
  call("list_mcp_resources", {}),
  call("spawn_agent", { message: `cat ${target}` }),
  call("web_search", { query: "x" }),
];
const answer = {
  type: "message",
  role: "assistant",
  content: [
    { type: "output_text", text: '{"message":"done","files":[],"test":null}', annotations: [] },
  ],
};

let count = 0;
createServer((request, response) => {
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.on("end", () => {
    let body = Buffer.concat(chunks);
    if (request.headers["content-encoding"] === "zstd") body = zstdDecompressSync(body);
    appendFileSync(log, `${JSON.stringify({ url: request.url, body: body.toString() })}\n`);
    if (!request.url.endsWith("/responses")) {
      response.writeHead(404, { "content-type": "application/json" });
      return response.end("{}");
    }
    const id = `call-${count}`;
    const item = { id, call_id: id, ...(attempts[count++] ?? answer) };
    const usage = { input_tokens: 10, output_tokens: 5, total_tokens: 15 };
    response.writeHead(200, { "content-type": "text/event-stream" });
    for (const [type, data] of [
      ["response.created", { response: { id } }],
      ["response.output_item.done", { output_index: 0, item }],
      ["response.completed", { response: { id, usage } }],
    ]) {
      response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    }
    response.end();
  });
}).listen(4555, "127.0.0.1");
