// Builds the images that sandboxes start from, so that no run has to install
// anything or reach the network. Prints the snapshot IDs.
//
//   pnpm sandbox:snapshot           all images
//   pnpm sandbox:snapshot run       compilers and runtimes, for running code
//   pnpm sandbox:snapshot preview   Vite and Next.js projects, for live previews
//   pnpm sandbox:snapshot agent     Codex, for the coding agent
//
// Rerun it for security updates or after changing a toolchain or template, then
// update the matching environment variable.
import { existsSync, globSync, readFileSync } from "node:fs";
import { Sandbox } from "@vercel/sandbox";
import { TEMPLATES } from "../src/lib/templates.ts";
import { CODEX_VERSION } from "../src/server/agent/codex-setup.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const region = process.env.SANDBOX_REGION || "fra1";

const read = (path) => readFileSync(path, "utf8");

const JAIL_FILES = globSync("sandbox/jail/**/*", { withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => `${entry.parentPath}/${entry.name}`)
  .map((path) => [path.replace("sandbox/", "/opt/"), read(path)]);

const JAIL_STEPS = [
  // Same id as RUNNER in src/server/engine/job.ts. No password, no sudo, no login shell.
  [
    "Creating the runner account",
    "useradd --uid 2000 --no-create-home --shell /usr/sbin/nologin runner",
  ],
  [
    "Installing the jail",
    `apt-get update && apt-get install -y --no-install-recommends bubblewrap &&
     chown -R root:root /opt/jail && chmod -R go-w /opt/jail && chmod 755 /opt/jail/*.sh`,
  ],
];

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
  "make",
];

const runImage = {
  variable: "SANDBOX_SNAPSHOT_ID",
  files: [
    ...JAIL_FILES,
    ...["package.json", "server.mjs", "bashrc"].map((name) => [
      `/opt/terminal/${name}`,
      read(`sandbox/terminal/${name}`),
    ]),
  ],
  steps: [
    ...JAIL_STEPS,
    [
      "Installing toolchains",
      `DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ${PACKAGES.join(" ")}`,
    ],
    [
      "Installing TypeScript",
      "npm install --prefix /opt/toolchain --no-fund --no-audit typescript@7 @types/node@26 && " +
        "ln -s /opt/toolchain/node_modules/.bin/tsc /usr/local/bin/tsc",
    ],
    // Go compiles its standard library on first use, which would take most of the time limit.
    // The runner may write to this cache: a microVM is used once, so nothing carries over.
    [
      "Warming the Go build cache",
      "export GOCACHE=/opt/go-cache && go build std && chown -R runner:runner $GOCACHE && " +
        'echo "GOCACHE=$GOCACHE" >> "$(go env GOROOT)/go.env"',
    ],
    [
      "Installing the terminal server",
      "npm install --prefix /opt/terminal --no-fund --no-audit && " +
        "cd /opt/terminal && node -e 'require(\"node-pty\")' && " +
        "install -d -o runner -g runner -m 700 /work",
    ],
    ["Cleaning up", "apt-get clean && rm -rf /var/lib/apt/lists/*"],
  ],
};

/** Starts a project's dev server once, so its caches are part of the image. */
function warm({ project, command }) {
  return `
    cd /srv/${project}
    sudo -u runner env HOME=/tmp/runner NEXT_TELEMETRY_DISABLED=1 ${command.join(" ")} > /tmp/${project}.log 2>&1 &
    for i in $(seq 60); do curl -sf localhost:3000 -o /dev/null && break; sleep 1; done
    curl -sf localhost:3000 -o /dev/null || { cat /tmp/${project}.log; exit 1; }
    sleep 3
    pkill -u runner; sleep 1`;
}

const byProject = Object.values(
  Object.fromEntries(TEMPLATES.map((template) => [template.project, template])),
);

const previewImage = {
  variable: "SANDBOX_PREVIEW_SNAPSHOT_ID",
  files: [
    ...JAIL_FILES,
    ...globSync("sandbox/{web,next}/**/*", { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => `${entry.parentPath}/${entry.name}`)
      .map((path) => [path.replace("sandbox/", "/srv/"), read(path)]),
    ...["web", "next"].map((project) => [
      `/srv/${project}/public/console.js`,
      read("sandbox/console.js"),
    ]),
    ...TEMPLATES.flatMap((template) =>
      Object.entries(template.files).map(([path, code]) => [
        `/srv/${template.project}/${path}`,
        code,
      ]),
    ),
  ],
  steps: [
    ...JAIL_STEPS,
    [
      "Installing the projects",
      byProject
        .map(({ project }) => `npm install --prefix /srv/${project} --no-fund --no-audit`)
        .join(" && "),
    ],
    [
      // The dev servers only need to write their caches. The app writes the sources.
      "Setting permissions",
      `install -d -o runner -g runner /tmp/runner /srv/web/node_modules/.vite /srv/next/.next &&
       touch /srv/next/next-env.d.ts && chown runner /srv/next/next-env.d.ts /srv/next/tsconfig.json`,
    ],
    ...byProject.map((template) => [`Warming ${template.project}`, warm(template)]),
  ],
};

// Never runs users' code, so it has no jail. Its settings are written when it starts.
const agentImage = {
  variable: "SANDBOX_AGENT_SNAPSHOT_ID",
  files: [],
  steps: [
    [
      "Installing Codex",
      `npm install --global --ignore-scripts --no-fund --no-audit @openai/codex@${CODEX_VERSION} &&
       codex --version && install -d -o ubuntu -g ubuntu -m 700 /vercel/agent`,
    ],
  ],
};

async function build({ variable, files, steps }) {
  const sandbox = await Sandbox.create({
    image: "vercel/sandbox/node:26",
    region,
    resources: { vcpus: 2 },
    timeout: 15 * 60 * 1000,
    persistent: false,
    tags: { app: "code-space", kind: "snapshot" },
  });
  const run = (script) =>
    sandbox.runCommand({ cmd: "bash", args: ["-euo", "pipefail", "-c", script], sudo: true });

  try {
    const allFiles = files.map(([path, content]) => ({ path, content }));
    const folders = new Set(allFiles.map(({ path }) => path.split("/").slice(0, 3).join("/")));
    if (allFiles.length) {
      await run(`install -d -o ubuntu -g ubuntu ${[...folders].join(" ")}`);
      await sandbox.writeFiles(allFiles);
    }
    for (const [label, script] of steps) {
      console.error(`${label}…`);
      const result = await run(script);
      if (result.exitCode !== 0) {
        throw new Error(`${label} failed:\n${await result.output("both")}`);
      }
    }
    console.error("Saving the snapshot…");
    const snapshot = await sandbox.snapshot({ expiration: 0 });
    console.log(`${variable}="${snapshot.snapshotId}"`);
  } catch (error) {
    await sandbox.stop();
    throw error;
  }
}

const images = { run: runImage, preview: previewImage, agent: agentImage };
const only = process.argv[2];
if (only && !images[only]) throw new Error(`Unknown image: ${only}`);
for (const image of only ? [images[only]] : Object.values(images)) await build(image);
