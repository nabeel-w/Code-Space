// Builds the sandbox image that code runs in: every compiler and runtime, plus
// the unprivileged account that user code runs as. Prints the snapshot ID.
//
//   pnpm sandbox:snapshot
//
// Rerun it to pick up security updates or after adding a language, then update
// SANDBOX_SNAPSHOT_ID.
import { existsSync } from "node:fs";
import { Sandbox } from "@vercel/sandbox";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const region = process.env.SANDBOX_REGION || "fra1";

const PACKAGES = [
  "python3",
  "gcc",
  "g++",
  "libc6-dev",
  "php-cli",
  "golang-go",
  "rustc",
  "ruby",
  "default-jdk-headless",
];

const STEPS = [
  ["Updating package lists", "apt-get update"],
  [
    "Installing toolchains",
    `DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ${PACKAGES.join(" ")}`,
  ],
  [
    "Installing TypeScript",
    "npm install --prefix /opt/toolchain --no-fund --no-audit typescript@7 @types/node@26 && " +
      "ln -s /opt/toolchain/node_modules/.bin/tsc /usr/local/bin/tsc",
  ],
  // Same id as RUNNER in src/server/engine/job.ts. No password, no sudo, no login shell.
  [
    "Creating the runner account",
    "useradd --uid 2000 --no-create-home --shell /usr/sbin/nologin runner",
  ],
  // Go compiles its standard library on first use, which would take most of the time limit.
  // The runner may write to this cache: a microVM is used once, so nothing carries over.
  [
    "Warming the Go build cache",
    "export GOCACHE=/opt/go-cache && go build std && chown -R runner:runner $GOCACHE && " +
      'echo "GOCACHE=$GOCACHE" >> "$(go env GOROOT)/go.env"',
  ],
  ["Cleaning up", "apt-get clean && rm -rf /var/lib/apt/lists/*"],
];

const sandbox = await Sandbox.create({
  image: "vercel/sandbox/node:26",
  region,
  resources: { vcpus: 2 },
  timeout: 15 * 60 * 1000,
  persistent: false,
  tags: { app: "code-space", kind: "snapshot" },
});

try {
  for (const [label, script] of STEPS) {
    console.log(`${label}…`);
    const result = await sandbox.runCommand({
      cmd: "bash",
      args: ["-euo", "pipefail", "-c", script],
      sudo: true,
    });
    if (result.exitCode !== 0) throw new Error(`${label} failed:\n${await result.output("both")}`);
  }
  console.log("Saving the snapshot…");
  const snapshot = await sandbox.snapshot({ expiration: 0 });
  console.log(`\nSANDBOX_SNAPSHOT_ID="${snapshot.snapshotId}"\nSANDBOX_REGION="${region}"`);
} catch (error) {
  await sandbox.stop();
  throw error;
}
