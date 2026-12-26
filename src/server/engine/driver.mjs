// Runs inside the sandbox, as root, and is uploaded with every run.
//
// It starts the user's program in a jail (sandbox/jail/jail.sh), enforces the time and
// output limits, and prints one JSON result. The program runs under a different user
// and cannot see this process.
//
// Usage: node driver.mjs job.json

import { spawn } from "node:child_process";
import { chownSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { constants } from "node:os";
import { join } from "node:path";

const job = JSON.parse(readFileSync(process.argv[2], "utf8"));

// Applied by a shell just before the program replaces it. The process limit
// contains fork bombs. The program also gets a lower priority than this driver, so it
// cannot delay the timer, and is the first thing killed if memory runs out.
const WRAPPER = `
{ ulimit -c 0 -n 256 -f 65536; } 2>/dev/null
${job.user ? "ulimit -u 256" : ""}
renice -n 10 $$ >/dev/null 2>&1
{ echo 1000 > /proc/self/oom_score_adj; } 2>/dev/null
exec "$@"
`;

mkdirSync(job.dir, { recursive: true, mode: 0o700 });
for (const [name, content] of Object.entries(job.files)) {
  const path = join(job.dir, name);
  writeFileSync(path, content);
  if (job.user) chownSync(path, job.user.uid, job.user.gid);
}
if (job.user) chownSync(job.dir, job.user.uid, job.user.gid);

const SIGNALS = new Map(Object.entries(constants.signals).map(([name, number]) => [number, name]));

function runStage({ command, timeoutMs, stdin = "" }) {
  return new Promise((resolve) => {
    const started = process.hrtime.bigint();
    const chunks = { stdout: [], stderr: [] };
    let remaining = job.outputBytes;
    let stoppedBy = null;

    const env = { ...job.env, PATH: job.path, HOME: job.dir, TMPDIR: job.dir, LANG: "C.UTF-8" };
    // The jail starts as root, so it gets the user's variables as arguments and not as
    // its own environment. It applies them after it has dropped root.
    const jailed = Object.entries(env).map(([name, value]) => `${name}=${value}`);
    const program = job.jail ? [job.jail, "run", job.dir, ...jailed, ...command] : command;
    const child = spawn("bash", ["-c", WRAPPER, "bash", ...program], {
      cwd: job.dir,
      env: job.jail ? { PATH: job.path } : env,
      detached: true, // Own process group, so background children die with it.
    });

    const kill = (reason) => {
      stoppedBy ??= reason;
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        // Already gone.
      }
    };
    const timer = setTimeout(() => kill("timeout"), timeoutMs);

    for (const name of ["stdout", "stderr"]) {
      child[name].on("data", (chunk) => {
        if (remaining <= 0) return;
        chunks[name].push(chunk.subarray(0, remaining));
        remaining -= chunk.length;
        if (remaining < 0) kill("output_limit");
      });
    }

    const finish = (exitCode, signal) => {
      clearTimeout(timer);
      resolve({
        stdout: Buffer.concat(chunks.stdout).toString("utf8"),
        stderr: Buffer.concat(chunks.stderr).toString("utf8"),
        exitCode,
        signal,
        stoppedBy,
        durationMs: Number((process.hrtime.bigint() - started) / 1_000_000n),
      });
    };

    child.on("error", (error) => {
      chunks.stderr.push(Buffer.from(error.message));
      finish(127, null);
    });
    child.on("exit", (exitCode, exitSignal) => {
      // The jail reports a program that was killed the way shells do, as 128 + signal.
      const killedBy = job.jail && SIGNALS.get(exitCode - 128);
      const [code, signal] = killedBy ? [null, killedBy] : [exitCode, exitSignal];
      kill(null); // Children left in the background would keep the pipes open.
      const pipes = [child.stdout, child.stderr];
      let settled = false;
      const settle = () => {
        if (settled) return;
        settled = true;
        finish(code, signal);
      };
      child.on("close", settle);
      // A child that left the process group can still hold a pipe, so do not wait forever.
      setTimeout(() => {
        for (const pipe of pipes) pipe.destroy();
        settle();
      }, 500).unref();
    });

    child.stdin.on("error", () => {}); // The program may exit without reading its input.
    child.stdin.end(stdin);
  });
}

const result = {};
if (job.compile) result.compile = await runStage(job.compile);
if (!job.compile || (result.compile.exitCode === 0 && !result.compile.stoppedBy)) {
  result.run = await runStage(job.run);
}
process.stdout.write(JSON.stringify(result), () => process.exit(0));
