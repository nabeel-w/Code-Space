import { execFile } from "node:child_process";
import { mkdtemp, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import type { Job } from "./job";
import { readResult } from "./job";

const run = promisify(execFile);

/** Runs the real driver on this machine, without switching user. */
async function drive(code: string, overrides: Partial<Job> = {}) {
  const root = await mkdtemp(join(tmpdir(), "driver-"));
  const job: Job = {
    dir: join(root, "work"),
    path: process.env.PATH!,
    files: { "main.js": code },
    env: {},
    outputBytes: 1000,
    run: { command: ["node", "main.js"], timeoutMs: 5000, stdin: "" },
    ...overrides,
  };
  await writeFile(join(root, "job.json"), JSON.stringify(job));
  const { stdout } = await run("node", ["src/server/engine/driver.mjs", join(root, "job.json")]);
  return { ...readResult(stdout), files: await readdir(job.dir) };
}

describe("driver", () => {
  it("captures output and the exit code", async () => {
    const result = await drive("console.log('out'); console.error('err'); process.exit(3)");
    expect(result).toMatchObject({
      status: "runtime_error",
      stdout: "out\n",
      stderr: "err\n",
      exitCode: 3,
    });
  });

  it("passes stdin and arguments through untouched", async () => {
    const code = `
      let input = "";
      process.stdin.on("data", (d) => (input += d)).on("end", () =>
        console.log(JSON.stringify([input, ...process.argv.slice(2)])));`;
    const args = ["$(whoami)", "; ls", 'a "quoted" b'];
    const result = await drive(code, {
      run: { command: ["node", "main.js", ...args], timeoutMs: 5000, stdin: "1 2\n" },
    });
    expect(JSON.parse(result.stdout)).toEqual(["1 2\n", ...args]);
  });

  it("stops a program that runs too long", async () => {
    const result = await drive("console.log('before'); while (true);", {
      run: { command: ["node", "main.js"], timeoutMs: 400, stdin: "" },
    });
    expect(result).toMatchObject({ status: "timeout", stdout: "before\n", signal: "SIGKILL" });
    expect(result.durationMs).toBeLessThan(2000);
  });

  it("stops a program that prints too much", async () => {
    const result = await drive("while (true) console.log('x'.repeat(100));");
    expect(result.status).toBe("output_limit");
    expect(result.stdout.length + result.stderr.length).toBe(1000);
  });

  it("does not wait for background children", async () => {
    const code = `
      require("child_process").spawn("sleep", ["30"], { stdio: "inherit" });
      console.log("done"); process.exit(0);`;
    const result = await drive(code);
    expect(result).toMatchObject({ status: "success", stdout: "done\n" });
    expect(result.durationMs).toBeLessThan(3000);
  });

  it("gives the program none of the driver's environment", async () => {
    process.env.DRIVER_SECRET = "leak";
    const result = await drive("console.log(Object.keys(process.env).sort().join())");
    delete process.env.DRIVER_SECRET;
    expect(result.stdout).not.toContain("DRIVER_SECRET");
    expect(result.stdout).toContain("HOME");
  });

  it("skips the run when compilation fails", async () => {
    const result = await drive("", {
      compile: {
        command: ["node", "-e", "console.error('bad'); process.exit(1)"],
        timeoutMs: 5000,
      },
    });
    expect(result).toMatchObject({ status: "compile_error", stderr: "bad\n", exitCode: 1 });
  });

  it("reports a missing toolchain instead of hanging", async () => {
    const result = await drive("", {
      run: { command: ["no-such-binary"], timeoutMs: 5000, stdin: "" },
    });
    expect(result).toMatchObject({ status: "runtime_error", exitCode: 127 });
  });
});
