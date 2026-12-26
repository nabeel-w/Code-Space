import { describe, expect, it } from "vitest";
import { LANGUAGES, type LanguageId } from "@/lib/languages";
import { LIMITS } from "./limits";
import { vercelSandbox } from "./vercel-sandbox";

async function run(
  language: LanguageId,
  code: string,
  stdin = "",
  args: string[] = [],
  env: Record<string, string> = {},
) {
  const { result, dispose } = await vercelSandbox.execute({ language, code, stdin, args, env });
  const usage = await dispose();
  console.log(language, result.status, `${result.durationMs}ms`, JSON.stringify(usage));
  return result;
}

describe.concurrent("languages", () => {
  it.each(LANGUAGES)("$label runs its starter code", async ({ id, starter }) => {
    expect(await run(id, starter)).toMatchObject({
      status: "success",
      stdout: "Hello, world!\n",
      stderr: "",
    });
  });

  it("reports compile errors separately", async () => {
    const result = await run("c", "int main(void) { return x; }");
    expect(result.status).toBe("compile_error");
    expect(result.stderr).toContain("main.c");
  });

  it("reports TypeScript type errors, and supports enums", async () => {
    expect(await run("typescript", 'const n: number = "x";')).toMatchObject({
      status: "compile_error",
      stdout: expect.stringContaining("TS2322"),
    });
    expect((await run("typescript", "enum E { A = 7 } console.log(E.A)")).stdout).toBe("7\n");
  });

  it("passes stdin and arguments", async () => {
    const code = "import sys\nprint(sys.stdin.read().strip(), sys.argv[1:])";
    expect((await run("python", code, "hi\n", ["$(id)"])).stdout).toBe("hi ['$(id)']\n");
  });

  it("passes variables, but not over its own", async () => {
    const code = "import os\nprint(os.environ['GREETING'], os.environ['HOME'])";
    const env = { GREETING: 'it\'s $HOME\n"ok"', HOME: "/root" };
    expect((await run("python", code, "", [], env)).stdout).toBe(`${env.GREETING} /work\n`);
  });
});

describe.concurrent("containment", () => {
  it("runs without root, sudo or access to the driver", async () => {
    const code = `
import os, subprocess, glob
print("uid", os.getuid())
print("sudo", subprocess.run(["sudo", "-n", "id"], capture_output=True).returncode != 0)
def denied(path):
    try: open(path).read(); return False
    except PermissionError: return True
    except FileNotFoundError: return None
print("job", denied("/vercel/job/job.json"), "shadow", denied("/etc/shadow"))
try: os.kill(int(os.getppid()), 9); print("killed parent")
except PermissionError: print("parent safe")
print("env", sorted(os.environ))`;
    const { stdout } = await run("python", code);
    expect(stdout).toContain("uid 2000");
    expect(stdout).toContain("sudo True");
    expect(stdout).toContain("job True shadow True");
    expect(stdout).toContain("parent safe");
    expect(stdout).not.toMatch(/VERCEL|TOKEN|SECRET|DATABASE/);
  });

  it("has no network, not even the metadata address", async () => {
    const code = `
import socket
for host, port in [("example.com", 443), ("1.1.1.1", 443), ("169.254.169.254", 80)]:
    try: socket.create_connection((host, port), 1.5); print("connected", host)
    except OSError: print("blocked", host)`;
    const { stdout } = await run("python", code);
    expect(stdout).not.toContain("connected");
    expect(stdout.match(/blocked/g)).toHaveLength(3);
  });

  it("stops an infinite loop", async () => {
    const result = await run("javascript", "while (true);");
    expect(result.status).toBe("timeout");
    expect(result.durationMs).toBeLessThan(LIMITS.runMs + 1000);
  });

  it("stops endless output", async () => {
    const result = await run("python", "while True: print('x' * 1000)");
    expect(result.status).toBe("output_limit");
    expect(result.stdout.length).toBeLessThanOrEqual(LIMITS.outputBytes);
  });

  it("survives a fork bomb", async () => {
    const code = "import os\nwhile True:\n  try: os.fork()\n  except OSError: pass";
    expect(["timeout", "runtime_error"]).toContain((await run("python", code)).status);
  });

  it("survives running out of memory", async () => {
    const result = await run("python", "x = []\nwhile True: x.append(bytearray(50_000_000))");
    expect(result.status).toBe("runtime_error");
  });
});
