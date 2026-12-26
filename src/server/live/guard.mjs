// Runs inside live sandboxes, as root. It starts the server in a jail (sandbox/jail),
// passes connections to it, and stops it once a CPU allowance is gone. The user can
// write endless loops, but cannot see, signal or change this process.
//
// Usage: node guard.mjs config.json
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { connect, createServer } from "node:net";

const { jail, command, cwd, env, user, cpuSeconds, port } = JSON.parse(
  readFileSync(process.argv[2], "utf8"),
);
rmSync(process.argv[2]); // It holds the user's variables.

const TICKS_PER_SECOND = 100;
/** CPU time used since boot, by everything, without idle and I/O wait. */
function cpuUsed() {
  const [user, nice, system, , , irq, softirq] = readFileSync("/proc/stat", "utf8")
    .split("\n", 1)[0]
    .trim()
    .split(/\s+/)
    .slice(1)
    .map(Number);
  return (user + nice + system + irq + softirq) / TICKS_PER_SECOND;
}

// The jail starts as root, so the user's variables are arguments and not its environment.
const variables = Object.entries(env).map(([name, value]) => `${name}=${value}`);
spawn(jail, ["live", cwd, ...variables, ...command], {
  cwd,
  env: { PATH: "/usr/local/bin:/usr/sbin:/usr/bin" },
  stdio: "ignore",
  detached: true,
});

const STOPPED = "Stopped: this sandbox used all of its CPU time.";
let stopped = false;
createServer((client) => {
  client.on("error", () => {});
  if (stopped) {
    const length = `content-length: ${STOPPED.length}\r\nconnection: close`;
    client.end(`HTTP/1.1 503 Stopped\r\ncontent-type: text/plain\r\n${length}\r\n\r\n${STOPPED}`);
    return;
  }
  const server = connect("/run/bridge/socket");
  client.pipe(server).pipe(client);
  client.on("close", () => server.destroySoon());
  server.on("error", () => {}).on("close", () => client.destroySoon());
}).listen(port, "0.0.0.0");

const start = cpuUsed();
const timer = setInterval(() => {
  if (cpuUsed() - start < cpuSeconds) return;
  clearInterval(timer);
  stopped = true;
  // Repeated, because a fork bomb can start new processes while it is being killed.
  for (let i = 0; i < 20; i++) spawnSync("pkill", ["-KILL", "-u", String(user.uid)]);
}, 2000);
