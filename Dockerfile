# syntax=docker/dockerfile:1

FROM node:26-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Installs the exact versions in the lockfile. Only runs again when they change.
FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install --global "$(node -p "require('./package.json').packageManager")"
RUN --mount=type=cache,target=/pnpm-store \
  pnpm install --frozen-lockfile --store-dir /pnpm-store

# Applies database migrations, then exits.
FROM dependencies AS migrate
COPY drizzle.config.ts ./
COPY src/db ./src/db
USER node
CMD ["node_modules/.bin/drizzle-kit", "migrate"]

FROM dependencies AS build
COPY . .
# Written into the static pages, so they have to be known here. Neither is a secret.
ARG APP_URL=http://localhost:3000
ARG SUPPORT_EMAIL=
ENV BUILD_STANDALONE=1
RUN node_modules/.bin/next build

FROM base AS app
ARG APP_URL=http://localhost:3000
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 APP_URL=$APP_URL
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# The only folder the app writes to: resized images.
RUN mkdir -p .next/cache && chown node:node .next/cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --start-interval=1s \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]
