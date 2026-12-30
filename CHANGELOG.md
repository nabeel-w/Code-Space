# Changelog

Notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Page views are counted with Vercel Web Analytics, on the production site only. It sets no cookies, and the query part of an address is never sent

### Changed

- The privacy policy describes the visit statistics

## [2.1.0] - 2026-12-27

A coding agent in the workspace. To upgrade your own copy, run `pnpm db:migrate` before you deploy. The agent stays hidden until you [set it up](https://github.com/nabeel-w/Code-Space#coding-agent-setup).

### Added

- A coding agent in the workspace. It explains, fixes and changes the open code, tests its changes in a sandbox, and shows a comparison to accept or reject (#21)
- `pnpm agent` connects the agent to a ChatGPT subscription through Codex, and switches it on and off (#21)
- Limits for the agent: 3 uses a day for each user, and 300 in 30 days for the whole site (#21)

### Changed

- The privacy policy says what the agent sends to OpenAI (#21)

## [2.0.0] - 2026-12-27

A full rebuild. The original Express and React app is in the git history up to commit `3ae4dfa`.

### Added

- Next.js App Router application in strict TypeScript, managed with pnpm (#1)
- Tailwind CSS and shadcn/ui with a green-on-black theme (#1)
- ESLint, Prettier and Vitest (#1)
- Environment variables checked at startup, with a documented `.env.example` (#1)
- CI that checks formatting, lint, types, tests and the build in parallel, plus a check that changes are recorded here (#2)
- Pull request and issue templates, and weekly dependency updates (#2)
- Accounts with email and password, using httpOnly cookie sessions stored in Postgres (#8)
- Snippets API, where every query is limited to the owner (#8)
- Code runs in a fresh Vercel Sandbox microVM with no network, as an unprivileged user, with time, output and process limits (#9)
- TypeScript with type checking, Go, Rust, Java, Ruby and Bash, alongside JavaScript, Python, C, C++ and PHP (#3)
- `POST /api/run`, which reports compile errors, runtime errors, timeouts and output limits separately (#9)
- Submissions are checked before they run. Code that looks hostile is blocked without starting a sandbox, and suspicious code is flagged (#4)
- A record of every run: language, status, verdict and resources used, but never the code or its output (#4)
- Daily credits and a rate limit for each user, and a site-wide limit that stops runs before the sandbox plan runs out (#5)
- Usage page and `GET /api/usage`, with credits left, runs per day, languages and recent runs (#5)
- Live previews of React, React with TanStack Router and Query, and Next.js projects, with hot reload. Each runs in its own microVM (#10)
- Saved code and environment variables are encrypted before they reach the database, with support for changing the key (#24)
- Environment variables for your own runs and previews. Values cannot be read back after saving (#24)
- Snippets can hold frontend projects with several files (#24)
- Interactive terminal in a restricted microVM, with all toolchains and your variables (#23)
- A CPU limit for each preview and terminal, so an endless loop cannot use up the site's allowance (#23)
- Standard input and program arguments (#9)
- User code is locked into its own folder. The rest of the machine, its processes and its network are hidden, and tools for downloading or administration are blocked (#29)
- Code that reads system files, looks outside its folder, inspects the network or downloads anything is blocked before it runs (#29)
- Workspace with a code editor, output, input, live preview and terminal side by side, saved code, and environment variables. It shows one pane at a time on phones (#6)
- Logos for every language, framework and file type (#6)
- Unsaved work is kept on your device until you save it or sign out (#6)
- Security headers, including a content security policy that limits frames and connections to the sandboxes (#6)
- Landing page with a demo terminal that runs the real threat engine, and a 3D animation of what happens during a run (#6)
- A page for every language and framework, with an example that can be opened in the workspace (#6)
- Search and sharing data for the public pages: descriptions, structured data, sitemap, social cards, and `llms.txt` for AI assistants (#6)
- README with artwork, screenshots and diagrams (#6)
- Sign in with Google, when it is set up. An incomplete setup only hides the button. It never joins an existing password account by itself (#28)
- Profile page with a year of activity, streaks and languages. It replaces the usage page (#28)
- Settings page to change your name and password, see and sign out your devices, connect Google, and delete your account (#28)
- Privacy policy, terms and support pages (#28)
- Expired sessions, and records of runs older than a year, are deleted (#28)
- Docker image that runs as an unprivileged user, and `docker compose up` to start the app with its own Postgres (#7)
- `GET /api/health`, which reports whether the app can reach its database (#7)
- Merging a new version creates its tag and GitHub release, with the notes from this file (#11)

### Changed

- Node.js 26 LTS for the app, CI and sandboxes (#9)
- PHP code is now a normal file and needs an opening `<?php` tag (#9)
- Data moved from MongoDB to Postgres on Neon, using Drizzle and checked-in migrations. Existing MongoDB data is not migrated (#8)

### Fixed

- Submitted code ran on the web server itself, with its environment, files and network, and with no time limit (#9)
- The terminal kept saying "Connected" after its connection had died, and lost what was typed. It now notices within seconds, reconnects, and sends the lost input once (#23)
- A preview stayed blank while it loaded. It now says so, and offers a reload when the connection hangs (#10)
- Any signed-in user could edit or delete another user's code (#8)
- Signing out did not end access to the code routes, and tokens effectively never expired (#8)

### Removed

- Express API, Mongoose models, Create React App client and the old Dockerfile (#1)
