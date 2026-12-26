# Changelog

Notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Next.js App Router application in strict TypeScript, managed with pnpm (#1)
- Tailwind CSS and shadcn/ui with a green-on-black theme (#1)
- ESLint, Prettier and Vitest (#1)
- Environment variables checked at startup, with a documented `.env.example` (#1)
- CI that checks formatting, lint, types, tests and the build in parallel, plus a check that changes are recorded here (#2)
- Pull request and issue templates, and weekly dependency updates (#2)

### Removed

- Express API, Mongoose models, Create React App client and the old Dockerfile (#1)
