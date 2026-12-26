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
pnpm sandbox:snapshot       # builds the two sandbox images and prints their IDs
```

Put the printed `SANDBOX_SNAPSHOT_ID` and `SANDBOX_PREVIEW_SNAPSHOT_ID` in `.env.local`.

## Languages

JavaScript, TypeScript, Python, C, C++, PHP, Go, Rust, Java, Ruby and Bash.

To add one:

1. Add an entry to `src/lib/languages.ts`.
2. Add its toolchain to `scripts/build-snapshot.mjs`, run `pnpm sandbox:snapshot run`, and update `SANDBOX_SNAPSHOT_ID`.
3. Run `pnpm test:sandbox`. Every registered language has to run its starter code.

## How code runs

1. The [threat engine](#threat-engine) looks for hostile code. If it blocks the run, no sandbox is started.
2. The app starts a new microVM from the snapshot, with all outbound network access off.
3. A small driver, running as root inside the microVM, starts the program in a [jail](#the-jail) as an unprivileged user.
4. The driver stops the program at 10 seconds or 64 KB of output, and returns one JSON result.
5. The microVM is destroyed. Nothing is reused between runs.

The microVM is the security boundary. The app's own secrets are never sent to it.

### The jail

Each user gets their own microVM, so there are never other users' files to find. Inside it, `sandbox/jail/jail.sh` uses [bubblewrap](https://github.com/containers/bubblewrap) to hide the machine itself from runs, previews and terminals:

| Your code can           | Your code cannot                                                      |
| ----------------------- | --------------------------------------------------------------------- |
| Write to its own folder | List or enter other folders. `/home`, `/root` and `/sys` do not exist |
| Write to `/tmp`         | Write anywhere else                                                   |
| Read the toolchains     | Read system settings, accounts or boot options                        |
| See its own processes   | See the driver or any other process                                   |
| Use `localhost`         | Reach a network, or see the machine's network interfaces              |

It also has no Linux capabilities and cannot gain any. Programs such as `curl`, `apt`, `npm` and `sudo` are replaced with a message. The toolchains in `/usr` have to be readable to work. They are public software and hold nothing private.

After changing the jail, run `pnpm sandbox:snapshot` and `pnpm test:sandbox`.

### Live previews

A preview runs a real dev server in its own microVM, and the page shows it in an iframe. Edits hot reload in about a second.

| Template         | Runs on                            |
| ---------------- | ---------------------------------- |
| React            | Vite                               |
| React + TanStack | Vite, TanStack Router and Query    |
| Next.js          | App Router, with server components |

- The packages are part of the image, so previews also have no outbound network access.
- Users can change files under `src/` (or `app/` for Next.js), but not the configuration.
- Each preview has its own `vercel.run` address, so its code cannot reach the app's page or cookies. Anyone who has the address can open it while it runs.
- A preview ends 3 minutes after its page closes, or after 10 minutes. Each user can have one.

The templates are in `src/lib/templates.ts`, and the projects around them are in `sandbox/`. After changing a project, run `pnpm sandbox:snapshot preview`.

### Terminal

The terminal is a real shell with every toolchain installed, in its own microVM. The browser connects to it directly over a WebSocket.

- Connecting needs a signed token that works once, within a minute, and only from the app's own origin.
- The shell runs as an unprivileged user, with no outbound network and none of the app's secrets.
- The connection can drop while the sandbox keeps running. The shell carries on, and a client can reconnect with a new token.
- Output is limited to 512 KB a second and 20 MB in total.
- It ends 3 minutes after its page closes, or after 20 minutes. Each user can have one.

### CPU limits

A small guard runs as root in every preview and terminal. It stops everything the user runs after 180 CPU-seconds in a preview or 120 in a terminal, so an endless loop cannot use up the site's allowance.

### Threat engine

`src/server/threats` checks code before it runs, looking for fork bombs, crypto miners, reverse shells, credential theft, destructive commands, sandbox escapes, downloads, and attempts to look at system files, other folders or the network. It also looks inside base64, hex, reversed and joined strings.

Each rule has a score, and scores add up:

| Score       | Verdict | Effect                              |
| ----------- | ------- | ----------------------------------- |
| 0 to 29     | allow   | Runs                                |
| 30 to 99    | flag    | Runs, and the findings are recorded |
| 100 or more | block   | Does not run                        |

Commands typed into a terminal are not checked. Matches in comments or program input can flag a run but not block it. Static checks can be evaded, so this is an early warning, not the security boundary.

## Private data

Saved code and environment variables are encrypted with AES-256-GCM before they reach the database. Each value is tied to its owner and record, so it cannot be read from another user's row. Snippet titles and variable names are not encrypted.

- The keys are in `ENCRYPTION_KEYS`, never in the database. **Back them up: without the key, saved code cannot be read.**
- Variable values are never sent back to the browser. They are passed to the user's own runs, previews and terminals, so that user's code can print them.
- The server decrypts code to run it, so this protects against a leaked database, not against someone who controls the app.
- To rotate the key, put a new entry first in `ENCRYPTION_KEYS`, run `pnpm db:reencrypt`, then remove the old entry.

## Usage limits

| Limit   | Default                    | Applies to                                                   |
| ------- | -------------------------- | ------------------------------------------------------------ |
| Credits | 50 a day                   | Each user. A run costs 1, a terminal 5 and a live preview 10 |
| Rate    | 6 runs a minute            | Each user, including blocked runs                            |
| Budget  | The Vercel Hobby allowance | The whole site, over 30 days                                 |

Previews and terminals stop at 80% of the budget and all runs stop at 95%, so one busy user cannot take the site down for everyone. The budget counts the CPU and time that Vercel reports for each sandbox. It does not see sandboxes started outside the app, such as `pnpm test:sandbox`.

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
| `pnpm sandbox:snapshot` | Build the sandbox images                                    |
| `pnpm db:generate`      | Create a migration after changing the schema                |
| `pnpm db:migrate`       | Apply migrations                                            |
| `pnpm db:reencrypt`     | Encrypt saved data again after adding a key                 |

## API

All routes use the session cookie set at sign-in. Errors are returned as `{ "error": "message" }`.

| Route                               | What it does                                                          |
| ----------------------------------- | --------------------------------------------------------------------- |
| `POST /api/auth/*`                  | Sign up, sign in and sign out                                         |
| `POST /api/run`                     | Run code. Body: `language`, `code`, and optional `stdin` and `args`   |
| `POST /api/previews`                | Start a preview. Body: `template` and `files`, a map of paths to code |
| `POST /api/terminals`               | Start a terminal. Returns the WebSocket `url` and a `token`           |
| `POST /api/sandboxes/:id/heartbeat` | Keep a preview or terminal running. Send one a minute                 |
| `POST /api/sandboxes/:id/token`     | A new token, for reconnecting to a terminal                           |
| `PATCH /api/sandboxes/:id`          | Update files in a running preview                                     |
| `DELETE /api/sandboxes/:id`         | Stop a preview or terminal                                            |
| `GET /api/usage`                    | Your credits, totals and recent runs                                  |
| `GET /api/variables`                | List your variables' names                                            |
| `PUT /api/variables/:name`          | Add or replace a variable. Body: `value`                              |
| `DELETE /api/variables/:name`       | Delete it                                                             |
| `GET /api/snippets`                 | List your snippets, without the code                                  |
| `POST /api/snippets`                | Save a snippet. Body: `title`, `language` (or template) and `files`   |
| `GET /api/snippets/:id`             | Read one of your snippets                                             |
| `PATCH /api/snippets/:id`           | Change its title or files                                             |
| `DELETE /api/snippets/:id`          | Delete it                                                             |

## Contributing

`main` is protected: every change goes through a pull request, and CI must pass.

1. Create a branch and make your change.
2. Add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md). CI checks for this when app code changes.
3. Run `pnpm format && pnpm lint && pnpm typecheck && pnpm test`.
4. Open a pull request that links its issue.
