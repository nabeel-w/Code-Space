// Runs inside live sandboxes, as root. It starts the server as the unprivileged user
// and stops everything that user runs once a CPU allowance is gone. The user can write
// endless loops, but cannot signal or change this process.
//
// Usage: node guard.mjs config.json
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";

const { command, cwd, env, user, cpuSeconds, port } = JSON.parse(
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

const [program, ...args] = command;
spawn(program, args, { cwd, env, uid: user.uid, gid: user.gid, stdio: "ignore", detached: true });

const start = cpuUsed();
const timer = setInterval(() => {
  if (cpuUsed() - start < cpuSeconds) return;
  clearInterval(timer);
  // Repeated, because a fork bomb can start new processes while it is being killed.
  for (let i = 0; i < 20; i++) spawnSync("pkill", ["-KILL", "-u", String(user.uid)]);
  createServer((_request, response) => {
    response.writeHead(503, { "content-type": "text/plain; charset=utf-8" });
    response.end("Stopped: this sandbox used all of its CPU time.");
  }).listen(port, "0.0.0.0");
}, 2000);
