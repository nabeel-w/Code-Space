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
| Tooling   | pnpm, ESLint, Prettier, Vitest          |

## Getting started

You need Node.js 22.19 or newer and [pnpm](https://pnpm.io).

```bash
git clone https://github.com/nabeel-w/Code-Space.git
cd Code-Space
pnpm install
cp .env.example .env.local
pnpm dev
```

Open http://localhost:3000.

## Scripts

| Command          | What it does               |
| ---------------- | -------------------------- |
| `pnpm dev`       | Start the dev server       |
| `pnpm build`     | Build for production       |
| `pnpm start`     | Serve the production build |
| `pnpm lint`      | Run ESLint                 |
| `pnpm typecheck` | Check types                |
| `pnpm test`      | Run unit tests             |
| `pnpm format`    | Format with Prettier       |

## Contributing

`main` is protected: every change goes through a reviewed pull request, and CI must pass.

1. Create a branch and make your change.
2. Add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md). CI checks for this when app code changes.
3. Run `pnpm format && pnpm lint && pnpm typecheck && pnpm test`.
4. Open a pull request that links its issue.
