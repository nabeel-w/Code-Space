# Code-Space

[![CI](https://github.com/nabeel-w/Code-Space/actions/workflows/ci.yml/badge.svg)](https://github.com/nabeel-w/Code-Space/actions/workflows/ci.yml)

Write code in the browser and run it in an isolated microVM.

> [!IMPORTANT]
> Version 2 is a full rebuild and is in progress. Follow it in the [v2.0.0 milestone](https://github.com/nabeel-w/Code-Space/milestone/1). The original Express and React app is in the git history up to commit `3ae4dfa`.

## Stack

| Part      | Choice                                  |
| --------- | --------------------------------------- |
| Framework | Next.js (App Router), strict TypeScript |
| UI        | Tailwind CSS, shadcn/ui                 |
| Database  | Postgres on Neon, Drizzle ORM           |
| Auth      | Better Auth, email and password         |
| Tooling   | pnpm, ESLint, Prettier, Vitest          |

## Getting started

You need Node.js 22.19 or newer, [pnpm](https://pnpm.io) and a Postgres database. A free [Neon](https://neon.tech) project works.

```bash
git clone https://github.com/nabeel-w/Code-Space.git
cd Code-Space
pnpm install
cp .env.example .env.local   # then fill in the values
pnpm db:migrate
pnpm dev
```

Open http://localhost:3000.

## Scripts

| Command            | What it does                                 |
| ------------------ | -------------------------------------------- |
| `pnpm dev`         | Start the dev server                         |
| `pnpm build`       | Build for production                         |
| `pnpm start`       | Serve the production build                   |
| `pnpm lint`        | Run ESLint                                   |
| `pnpm typecheck`   | Check types                                  |
| `pnpm test`        | Run unit tests                               |
| `pnpm format`      | Format with Prettier                         |
| `pnpm db:generate` | Create a migration after changing the schema |
| `pnpm db:migrate`  | Apply migrations                             |

## API

All routes use the session cookie set at sign-in. Errors are returned as `{ "error": "message" }`.

| Route                      | What it does                         |
| -------------------------- | ------------------------------------ |
| `POST /api/auth/*`         | Sign up, sign in and sign out        |
| `GET /api/snippets`        | List your snippets, without the code |
| `POST /api/snippets`       | Save a snippet                       |
| `GET /api/snippets/:id`    | Read one of your snippets            |
| `PATCH /api/snippets/:id`  | Change its title, language or code   |
| `DELETE /api/snippets/:id` | Delete it                            |

## Contributing

`main` is protected: every change goes through a reviewed pull request, and CI must pass.

1. Create a branch and make your change.
2. Add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md). CI checks for this when app code changes.
3. Run `pnpm format && pnpm lint && pnpm typecheck && pnpm test`.
4. Open a pull request that links its issue.
