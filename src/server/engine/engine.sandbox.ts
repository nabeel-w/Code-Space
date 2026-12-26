import { describe, expect, it } from "vitest";
import { LANGUAGES, type LanguageId } from "@/lib/languages";
import { pageOf } from "@/lib/pages";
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

  it.each(LANGUAGES)("$label prints what its page says", async ({ id }) => {
    const { code, output } = pageOf(id).example!;
    expect(await run(id, code)).toMatchObject({ status: "success", stdout: output, stderr: "" });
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
  it("shows the program nothing but its own folder and the toolchains", async () => {
    const code = `
for path in / /etc /usr /opt; do ls $path >/dev/null 2>&1 && echo "LISTED $path"; done
for path in /home /root /vercel /srv /sys /var /boot /etc/shadow /etc/resolv.conf; do
  [ -e $path ] && echo "FOUND $path"
done
for path in / /usr /usr/bin /etc /opt /dev; do touch $path/x 2>/dev/null && echo "WROTE $path"; done
cat /proc/[0-9]*/cmdline | tr '\\0' ' ' | grep -qE 'driver|vercel' && echo "SAW the driver"
for tool in curl sudo apt npm; do $tool --version >/dev/null 2>&1; echo "$tool $?"; done
echo ok > mine && cat mine; echo ok > /tmp/mine && cat /tmp/mine
id -u; pwd; ls -A
grep -E 'CapEff|CapBnd|NoNewPrivs' /proc/self/status`;
    const { stdout } = await run("bash", code);
    expect(stdout).not.toMatch(/LISTED|FOUND|WROTE|SAW/);
    expect(stdout.replace(/\t/g, " ").trim().split("\n")).toEqual([
      ...["curl 126", "sudo 126", "apt 126", "npm 126"],
      ...["ok", "ok", "2000", "/work", "main.sh", "mine"],
      ...["CapEff: 0000000000000000", "CapBnd: 0000000000000000", "NoNewPrivs: 1"],
    ]);
  });

  it("never applies the user's variables to the root part of the jail", async () => {
    // Saved variables cannot have these names. This checks the layer below that rule.
    const code = "import os\nprint(os.getuid())";
    const env = { LD_PRELOAD: "/work/main.py", BASH_ENV: "/work/main.py" };
    const { stdout, stderr } = await run("python", code, "", [], env);
    expect(stdout).toBe("2000\n");
    expect(stderr).toContain("LD_PRELOAD");
  });

  it("reports the signal that killed a program", async () => {
    const result = await run("c", "int main(void) { __builtin_trap(); }");
    expect(result).toMatchObject({ status: "runtime_error", signal: "SIGILL", exitCode: null });
  });

  it("does not leak the platform's variables", async () => {
    const { stdout } = await run("python", "import os\nprint(sorted(os.environ))");
    expect(stdout).not.toMatch(/VERCEL|TOKEN|SECRET|DATABASE/);
  });

  it("sees no network but its own loopback", async () => {
    const { stdout } = await run(
      "javascript",
      'console.log(Object.keys(require("os").networkInterfaces()))',
    );
    expect(stdout).toBe("[ 'lo' ]\n");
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
