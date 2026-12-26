// Serves one shell over a WebSocket. Runs as the unprivileged user, so nothing a
// client sends can do more than the user's own shell can.
//
// The first message has to be { type: "auth", token }. After that, the client sends
// "input", "resize", "file" and "ping" messages. Shell output is sent as binary frames,
// and everything else as JSON.
//
// Connections can die without either side being told. So input and pings are answered
// with the number of inputs received so far: a client that gets no answer connects
// again, and sends only what is missing.
import { createHmac, timingSafeEqual } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { spawn } from "node-pty";
import { WebSocketServer } from "ws";

const { TERMINAL_KEY, TERMINAL_ORIGIN, ...env } = process.env;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const MAX_BYTES_PER_SECOND = 512 * 1024;
const MAX_SCROLLBACK = 64 * 1024;
const MAX_BUFFERED = 1024 * 1024;

const LIMITS = "ulimit -c 0 -n 512 -f 131072 -u 256; exec bash --rcfile /opt/terminal/bashrc -i";
const shell = spawn("bash", ["-c", LIMITS], {
  name: "xterm-256color",
  cols: 80,
  rows: 24,
  cwd: env.HOME,
  env,
  encoding: null,
});

let client = null;
let received = 0;
let scrollback = Buffer.alloc(0);
let total = 0;
let second = 0;
let paused = false;

const send = (socket, message) => socket.send(JSON.stringify(message));

function resumeWhenReady() {
  if (paused && second < MAX_BYTES_PER_SECOND && (client?.bufferedAmount ?? 0) < MAX_BUFFERED) {
    paused = false;
    shell.resume();
  }
}

shell.onData((chunk) => {
  total += chunk.length;
  second += chunk.length;
  scrollback = Buffer.concat([scrollback, chunk]).subarray(-MAX_SCROLLBACK);
  client?.send(chunk);
  if (total > MAX_TOTAL_BYTES) end("output_limit");
  else if (second > MAX_BYTES_PER_SECOND || (client?.bufferedAmount ?? 0) > MAX_BUFFERED) {
    paused = true;
    shell.pause();
  }
});
setInterval(() => {
  second = 0;
  resumeWhenReady();
}, 1000);
setInterval(resumeWhenReady, 50);
// The proxy in front of the sandbox drops connections that are silent for long.
setInterval(() => client?.ping(), 25_000);

shell.onExit(() => end("exit"));

function end(reason) {
  if (client) {
    send(client, { type: "end", reason });
    client.close(1000);
  }
  setTimeout(() => process.exit(0), 300);
}

// Tokens are "expiry.nonce.signature", and each works once.
const used = new Set();
function accept(token) {
  const [expiry, nonce, signature] = String(token).split(".");
  if (!nonce || !signature || used.has(nonce) || !(Number(expiry) > Date.now())) return false;
  const expected = createHmac("sha256", TERMINAL_KEY).update(`${expiry}.${nonce}`).digest();
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
  used.add(nonce);
  return true;
}

const size = (value, max) => Math.min(max, Math.max(2, Math.floor(Number(value)) || 2));

const handlers = {
  input({ data }) {
    shell.write(String(data));
    received += 1;
    handlers.ping();
  },
  ping: () => send(client, { type: "ack", received }),
  resize: ({ cols, rows }) => shell.resize(size(cols, 500), size(rows, 200)),
  async file({ name, content }) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/.test(name)) return;
    await writeFile(join(env.HOME, name), String(content));
    if (client) send(client, { type: "saved", name });
  },
};

const server = createServer((_request, response) => response.end("ok"));
const sockets = new WebSocketServer({
  server,
  maxPayload: 256 * 1024,
  verifyClient: ({ origin }) => origin === TERMINAL_ORIGIN,
});

sockets.on("connection", (socket) => {
  let ready = false;
  const timer = setTimeout(() => socket.close(4401), 5000);
  socket.on("error", () => {});
  socket.on("close", () => {
    clearTimeout(timer);
    if (client === socket) client = null;
  });
  socket.on("message", async (raw) => {
    try {
      const message = JSON.parse(raw.toString());
      if (ready) {
        // Late input from a replaced connection was already sent again on the new one.
        if (client === socket) await handlers[message.type]?.(message);
        return;
      }
      if (message.type !== "auth" || !accept(message.token)) return socket.close(4401);
      ready = true;
      clearTimeout(timer);
      client?.close(4409); // One client at a time. The newest wins.
      client = socket;
      handlers.resize(message);
      send(socket, { type: "ready", received });
      if (scrollback.length) socket.send(scrollback);
    } catch {
      if (!ready) socket.close(4400);
    }
  });
});

server.listen(3000, "0.0.0.0");
