<div align="center">

<img src="src/assets/banner.webp" alt="Seven small retro computers with smiling faces, each sealed under its own glass dome. The last one dissolves into pixels." width="100%">

# Code-Space

**Every run gets its own tiny computer.**

Write code in your browser. It runs in a sealed microVM that is deleted afterwards.

<img src="docs/languages.svg" alt="JavaScript, TypeScript, Python, C, C++, PHP, Go, Rust, Java, Ruby, Bash, React, TanStack and Next.js" width="640">

[What it does](#what-it-does) · [How a run works](#how-a-run-works) · [Try to escape](#the-jail) · [Run it yourself](#getting-started) · [API](#api)

</div>

> [!IMPORTANT]
> **Try it at [code-space-inky.vercel.app](https://code-space-inky.vercel.app).** Version 2 is a full rebuild. The original Express and React app is in the git history up to commit `3ae4dfa`.

## What it does

![The workspace: saved projects on the left, a React component in the editor, and its live preview, a Game of Life, on the right](src/assets/workspace.webp)

- **11 languages and 3 frontend stacks.** Programs take input and arguments. React, TanStack and Next.js projects get a live preview that hot reloads while you type.
- **A real Linux terminal** with every compiler, in its own microVM. If the connection drops, you get your shell back.
- **A coding agent** that explains, fixes and tests your code, and changes nothing until you accept it. Optional.
- **A threat engine** that reads code before it runs, and refuses the nasty kind.
- **Encrypted storage** for saved code and environment variables.
- **A profile** with a year of activity, streaks, languages and your daily allowance, and settings for your devices, password and account.

It also works on a phone:

<img src="docs/phone.webp" alt="The editor and a live preview on a phone" width="560">

And it keeps count:

<img src="docs/profile.webp" alt="A profile page with a graph of runs per day over a year, streaks, and languages" width="700">

## How a run works

```mermaid
sequenceDiagram
    actor You
    participant App as Next.js app
    participant Threat as Threat engine
    participant VM as New microVM
    You->>App: Code, input, arguments
    App->>Threat: Is this hostile?
    alt It looks hostile
        Threat-->>You: Blocked, with the reason and line
    else It looks fine
        App->>VM: Boot from a prepared image, without a network
        Note over VM: Compile and run in a jail:<br/>no privileges, one folder,<br/>10 seconds, 64 KB of output
        VM-->>App: Output, errors, exit code
        App->>VM: Destroy
        App-->>You: Result
    end
```

## Inside the sandbox

```mermaid
flowchart LR
    Browser["Your browser"]
    subgraph Vercel["Vercel"]
        App["Next.js app<br/>+ threat engine"]
        subgraph Run["microVM: one run"]
            Driver["Driver"] --> Jail1["Jail<br/>your program"]
        end
        subgraph Live["microVM: preview or terminal"]
            Guard["Guard<br/>counts CPU time"] --> Jail2["Jail<br/>dev server or shell"]
        end
    end
    DB[("Postgres on Neon<br/>encrypted code")]
    Browser -->|HTTPS| App
    App <--> DB
    App -->|starts and destroys| Run
    App -->|starts and stops| Live
    Browser <-->|"iframe or WebSocket"| Guard
```

The microVM is the security boundary. The app's own secrets are never sent to it, outbound network access is off, and nothing is reused between runs. A small driver, running as root inside the microVM, starts the program as an unprivileged user, stops it at 10 seconds or 64 KB of output, and returns one JSON result.

### The jail

<img src="src/assets/escape.webp" alt="A cartoon bomb, a beetle and a crowbar fail to break out of a glass dome" width="260" align="right">

Each user gets their own microVM, so there are never other users' files to find. Inside it, `sandbox/jail/jail.sh` uses [bubblewrap](https://github.com/containers/bubblewrap) to hide the machine itself from runs, previews and terminals:

| Your code can           | Your code cannot                                                      |
| ----------------------- | --------------------------------------------------------------------- |
| Write to its own folder | List or enter other folders. `/home`, `/root` and `/sys` do not exist |
| Write to `/tmp`         | Write anywhere else                                                   |
| Read the toolchains     | Read system settings, accounts or boot options                        |
| See its own processes   | See the driver or any other process                                   |
| Use `localhost`         | Reach a network, or see the machine's network interfaces              |

It also has no Linux capabilities and cannot gain any. Programs such as `curl`, `apt`, `npm` and `sudo` are replaced with a message. The toolchains in `/usr` have to be readable to work. They are public software and hold nothing private.

![A terminal where leaving the folder, listing the root folder and using curl are all refused](src/assets/terminal.webp)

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
- The connection can drop while the sandbox keeps running. The shell carries on, and a client can reconnect with a new token. The shell confirms all input, so the page notices a dead connection within seconds and sends again only what was lost.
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

## Coding agent

The agent is [Codex](https://github.com/openai/codex), signed in with the ChatGPT subscription of whoever runs the site. It is hidden until you [connect it](#coding-agent-setup).

```mermaid
flowchart LR
  A[Message, code<br>and last output] --> B{Uses left?<br>Agent free?}
  B --> C[Codex in its own microVM<br>can only reach OpenAI]
  C -- code to test --> D[Threat engine and<br>a sandbox without network]
  D -- result --> C
  C --> E[Comparison in the workspace]
  E --> F[Accept or reject]
```

- **It has no tools.** Shell, files, web search, apps and plugins are switched off in Codex. It can only answer with text, new file contents, and a request to run a test.
- **Its tests run like your own code**, through the same checks, credits and sandboxes, but without your saved variables.
- **Code and output are treated as data**, because they can contain instructions meant for the agent. Answers are shown as plain text, without links or images.
- **One request at a time**, for the whole site. Each one gets at most 4 answers, and no further answer starts after 100,000 tokens.
- **The sign-in** is encrypted with `ENCRYPTION_KEYS` in the database, and only decrypted into the agent's microVM. Codex renews it, so it is saved again after every answer. No route can read or replace it.

`src/server/agent/codex.sandbox.ts` checks this with a fake model that tries to read the sign-in and write files. Run it after changing `CODEX_VERSION`, because a new version can bring new tools.

## Private data

Saved code and environment variables are encrypted with AES-256-GCM before they reach the database. Each value is tied to its owner and record, so it cannot be read from another user's row. Snippet titles and variable names are not encrypted.

- The keys are in `ENCRYPTION_KEYS`, never in the database. **Back them up: without the key, saved code cannot be read.**
- Variable values are never sent back to the browser. They are passed to the user's own runs, previews and terminals, so that user's code can print them.
- The server decrypts code to run it, so this protects against a leaked database, not against someone who controls the app.
- To rotate the key, put a new entry first in `ENCRYPTION_KEYS`, run `pnpm db:reencrypt`, then remove the old entry.

### Accounts

- Google's access tokens and profile pictures are not stored.
- Deleting an account stops its sandboxes and removes everything it owns. What its runs cost stays, without the user, because the site's budget counts it.
- Sessions end after 7 days without use. Ended ones, and runs older than a year, are deleted at the next sign-in by anyone.
- `/privacy` describes all of this to users. **Change it whenever you change what is stored.** If you run your own copy, it needs your own details, and a check by someone who knows the law where you are.

## Usage limits

| Limit   | Default                    | Applies to                                                   |
| ------- | -------------------------- | ------------------------------------------------------------ |
| Credits | 50 a day                   | Each user. A run costs 1, a terminal 5 and a live preview 10 |
| Rate    | 6 runs a minute            | Each user, including blocked runs                            |
| Agent   | 3 uses a day               | Each user, and 300 in 30 days for the whole site             |
| Budget  | The Vercel Hobby allowance | The whole site, over 30 days                                 |

Previews and terminals stop at 80% of the budget and all runs stop at 95%, so one busy user cannot take the site down for everyone. The budget counts the CPU and time that Vercel reports for each sandbox. It does not see sandboxes started outside the app, such as `pnpm test:sandbox`.

Credits reset at midnight UTC. All limits can be changed with environment variables; see `.env.example`.

## Stack

| Part      | Choice                                  |
| --------- | --------------------------------------- |
| Framework | Next.js (App Router), strict TypeScript |
| UI        | Tailwind CSS, shadcn/ui                 |
| Database  | Postgres on Neon, Drizzle ORM           |
| Sandboxes | Vercel Sandbox (Firecracker microVMs)   |
| Auth      | Better Auth, with email or Google       |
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
pnpm sandbox:snapshot       # builds the sandbox images and prints their IDs
```

Put the printed `SANDBOX_SNAPSHOT_ID` and `SANDBOX_PREVIEW_SNAPSHOT_ID` in `.env.local`.

### Coding agent setup

Optional. You need a ChatGPT subscription that includes Codex. A subscription is meant for one person, so read OpenAI's terms before you offer this to others.

1. Run `pnpm sandbox:snapshot agent`, and set the `SANDBOX_AGENT_SNAPSHOT_ID` that it prints.
2. Run `pnpm agent connect` and sign in. It uses a temporary folder, so your own Codex sign-in is not touched.
3. In ChatGPT, open Settings, then Data controls, and turn off "Improve the model for everyone".

`pnpm agent status` shows whether it works, `off` and `on` switch it, and `remove` deletes the stored sign-in. These commands act on the database in `DATABASE_URL`.

### Google sign-in

Optional. Without it, the button is hidden and people register with an email and password.

1. In the [Google Cloud console](https://console.cloud.google.com/auth/overview), create a project and set up its consent screen. The home, privacy and terms pages are `/`, `/privacy` and `/terms`. Only the basic scopes are used: `openid`, `email` and `profile`.
2. Create an OAuth client of the type "Web application" for each place the app runs, with the redirect address `<APP_URL>/api/auth/callback/google`.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

Set `SUPPORT_EMAIL` as well. The privacy and support pages show it, and it is read when the app is built.

Google never signs anyone in to an existing password account by itself, because the email of such an account is not verified. Its owner can connect Google in the settings.

### Vercel

Connect the repository to a Vercel project, and add the values from `.env.example` to it. Leave out `VERCEL_OIDC_TOKEN`: Vercel provides that itself. Every merge to `main` is then deployed.

Run `pnpm db:migrate` yourself before you merge a new migration. Deployments do not do it.

To count page views, open **Analytics** in the Vercel dashboard, select the project, choose **Enable**, and deploy again. Only the production deployment is counted. Queries are removed from addresses before they are sent, because they can hold the ID of saved code.

### Docker

With Docker, one command starts the app and its own Postgres, and applies the migrations:

```bash
cp .env.example .env.local   # then set BETTER_AUTH_SECRET and ENCRYPTION_KEYS
docker compose up --build
```

The app is at `http://localhost:3000`. For development, `docker compose up db` starts only the database.

- The image holds only what the server needs. It runs as an unprivileged user, on a read-only file system.
- No settings from `.env.local` go into the image. They are read when it starts.
- `APP_URL` and `SUPPORT_EMAIL` are the exception. They are written into the public pages, so set them in your shell when you build.
- `GET /api/health` answers 200 when the app can reach its database, and 503 when it cannot.
- Code still runs in Vercel Sandbox, never in this container. That needs `VERCEL_TOKEN`, `VERCEL_TEAM_ID` and `VERCEL_PROJECT_ID`, and the two snapshot IDs.

`docker compose down` stops everything and keeps the data. Adding `--volumes` deletes the data too.

## Adding a language

1. Add an entry to `src/lib/languages.ts`.
2. Add its toolchain to `scripts/build-snapshot.mjs`, run `pnpm sandbox:snapshot run`, and update `SANDBOX_SNAPSHOT_ID`.
3. Add its logo to `src/components/tech-icon.tsx`, and its public page to `src/lib/pages.ts`, with an example and the output it prints.
4. Run `pnpm test:sandbox`. Every registered language has to run its starter code and its example.

## Public pages

The home page and one page for each language (`/run/python` and so on) are static. Their text lives in `src/lib/faq.ts` and `src/lib/pages.ts`, which also feed the structured data, `sitemap.xml`, the social cards, and `llms.txt` for AI assistants. The demo terminal on the home page runs the real threat engine in the browser.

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
| `pnpm agent`            | Connect, check, switch off or remove the coding agent       |
| `pnpm db:generate`      | Create a migration after changing the schema                |
| `pnpm db:migrate`       | Apply migrations                                            |
| `pnpm db:reencrypt`     | Encrypt saved data again after adding a key                 |

## API

All routes except `/api/health` use the session cookie set at sign-in. Errors are returned as `{ "error": "message" }`.

| Route                               | What it does                                                          |
| ----------------------------------- | --------------------------------------------------------------------- |
| `POST /api/auth/*`                  | Sign up, sign in and sign out                                         |
| `POST /api/run`                     | Run code. Body: `language`, `code`, and optional `stdin` and `args`   |
| `POST /api/agent`                   | Ask the agent. Answers with one JSON event per line                   |
| `POST /api/previews`                | Start a preview. Body: `template` and `files`, a map of paths to code |
| `POST /api/terminals`               | Start a terminal. Returns the WebSocket `url` and a `token`           |
| `POST /api/sandboxes/:id/heartbeat` | Keep a preview or terminal running. Send one a minute                 |
| `POST /api/sandboxes/:id/token`     | A new token, for reconnecting to a terminal                           |
| `PATCH /api/sandboxes/:id`          | Update files in a running preview                                     |
| `DELETE /api/sandboxes/:id`         | Stop a preview or terminal                                            |
| `GET /api/usage`                    | Your credits, totals and recent runs                                  |
| `GET /api/health`                   | Whether the app can reach its database                                |
| `DELETE /api/account/sessions`      | Sign out all other devices                                            |
| `DELETE /api/account/sessions/:id`  | Sign out one device                                                   |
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

### Releases

In a pull request, change `version` in `package.json`, and move the **Unreleased** entries in the changelog under a heading like `## [2.1.0] - 2027-01-31`. CI fails if that section is missing or empty. Merging creates the tag and the GitHub release.
