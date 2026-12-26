# Code-Space

Write code in the browser and run it in an isolated microVM.

> [!IMPORTANT]
> Version 2 is a full rebuild and is in progress. Follow it in the [v2.0.0 milestone](https://github.com/nabeel-w/Code-Space/milestone/1). The original Express and React app is in the git history up to commit `3ae4dfa`.

## Stack

| Part      | Choice                                  |
| --------- | --------------------------------------- |
| Framework | Next.js (App Router), strict TypeScript |
| UI        | Tailwind CSS, shadcn/ui                 |
| Database  | Postgres on Neon, Drizzle ORM           |
| Sandboxes | Vercel Sandbox (Firecracker microVMs)   |
| Auth      | Better Auth, email and password         |
| Tooling   | pnpm, ESLint, Prettier, Vitest          |

## Getting started

You need Node.js 26, [pnpm](https://pnpm.io) and a Postgres database. A free [Neon](https://neon.tech) project works.

```bash
git clone https://github.com/nabeel-w/Code-Space.git
cd Code-Space
pnpm install
cp .env.example .env.local   # then fill in the values
pnpm db:migrate
pnpm dev
```

Open http://localhost:3000.

### Sandboxes

Running code needs a [Vercel](https://vercel.com) account. The free Hobby plan includes sandboxes.

```bash
pnpm dlx vercel link        # connect the folder to a Vercel project
pnpm dlx vercel env pull    # adds a sandbox token to .env.local, valid for 12 hours
pnpm sandbox:snapshot       # installs the compilers once and prints a snapshot ID
```

Put the printed `SANDBOX_SNAPSHOT_ID` in `.env.local`.

## Languages

JavaScript, TypeScript, Python, C, C++, PHP, Go, Rust, Java, Ruby and Bash.

To add one:

1. Add an entry to `src/lib/languages.ts`.
2. Add its toolchain to `scripts/build-snapshot.mjs`, run `pnpm sandbox:snapshot`, and update `SANDBOX_SNAPSHOT_ID`.
3. Run `pnpm test:sandbox`. Every registered language has to run its starter code.

## How code runs

1. The [threat engine](#threat-engine) looks for hostile code. If it blocks the run, no sandbox is started.
2. The app starts a new microVM from the snapshot, with all outbound network access off.
3. A small driver, running as root inside the microVM, starts the program as an unprivileged user with a limited environment.
4. The driver stops the program at 10 seconds or 64 KB of output, and returns one JSON result.
5. The microVM is destroyed. Nothing is reused between runs.

The microVM is the security boundary. The app's own secrets are never sent to it.

### Threat engine

`src/server/threats` checks code before it runs, looking for fork bombs, crypto miners, reverse shells, credential theft, destructive commands and sandbox escapes. It also looks inside base64, hex, reversed and joined strings.

Each rule has a score, and scores add up:

| Score       | Verdict | Effect                              |
| ----------- | ------- | ----------------------------------- |
| 0 to 29     | allow   | Runs                                |
| 30 to 99    | flag    | Runs, and the findings are recorded |
| 100 or more | block   | Does not run                        |

Matches in comments or program input can flag a run but not block it. Static checks can be evaded, so this is an early warning, not the security boundary.

## Usage limits

| Limit   | Default                    | Applies to                                           |
| ------- | -------------------------- | ---------------------------------------------------- |
| Credits | 50 a day                   | Each user. A run costs 1 and a live preview costs 10 |
| Rate    | 6 runs a minute            | Each user, including blocked runs                    |
| Budget  | The Vercel Hobby allowance | The whole site, over 30 days                         |

Previews stop at 80% of the budget and all runs stop at 95%, so one busy user cannot take the site down for everyone. The budget counts the CPU and time that Vercel reports for each sandbox. It does not see sandboxes started outside the app, such as `pnpm test:sandbox`.

Credits reset at midnight UTC. All limits can be changed with environment variables; see `.env.example`.

## Scripts

| Command                 | What it does                                                |
| ----------------------- | ----------------------------------------------------------- |
| `pnpm dev`              | Start the dev server                                        |
| `pnpm build`            | Build for production                                        |
| `pnpm start`            | Serve the production build                                  |
| `pnpm lint`             | Run ESLint                                                  |
| `pnpm typecheck`        | Check types                                                 |
| `pnpm test`             | Run unit tests                                              |
| `pnpm format`           | Format with Prettier                                        |
| `pnpm test:sandbox`     | Run the engine tests in real sandboxes. Uses plan allowance |
| `pnpm sandbox:snapshot` | Build the sandbox image                                     |
| `pnpm db:generate`      | Create a migration after changing the schema                |
| `pnpm db:migrate`       | Apply migrations                                            |

## API

All routes use the session cookie set at sign-in. Errors are returned as `{ "error": "message" }`.

| Route                      | What it does                                                        |
| -------------------------- | ------------------------------------------------------------------- |
| `POST /api/auth/*`         | Sign up, sign in and sign out                                       |
| `POST /api/run`            | Run code. Body: `language`, `code`, and optional `stdin` and `args` |
| `GET /api/usage`           | Your credits, totals and recent runs                                |
| `GET /api/snippets`        | List your snippets, without the code                                |
| `POST /api/snippets`       | Save a snippet                                                      |
| `GET /api/snippets/:id`    | Read one of your snippets                                           |
| `PATCH /api/snippets/:id`  | Change its title, language or code                                  |
| `DELETE /api/snippets/:id` | Delete it                                                           |

## Contributing

`main` is protected: every change goes through a reviewed pull request, and CI must pass.

1. Create a branch and make your change.
2. Add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md). CI checks for this when app code changes.
3. Run `pnpm format && pnpm lint && pnpm typecheck && pnpm test`.
4. Open a pull request that links its issue.
