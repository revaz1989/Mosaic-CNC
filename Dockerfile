# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /app
# Pre-activate pnpm at build time (internet available) so the runtime container
# — which runs on an internal-only network — never needs to download it.
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate

# ---------------------------------------------------------------------------
# Build: install all deps, generate Prisma client, build Next.js.
# A dummy DATABASE_URL satisfies prisma.config.ts / src/lib/db.ts at build time;
# static rendering must never use a production database.
# ---------------------------------------------------------------------------
FROM base AS build
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build?schema=public"
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm prisma generate
RUN pnpm build

# ---------------------------------------------------------------------------
# Reuse the dependency layers on the small production VPS. No second copy of
# node_modules. Compose supplies DATABASE_URL at runtime.
# ---------------------------------------------------------------------------
FROM build AS runner
ENV DATABASE_URL=""
ENV NODE_ENV=production
WORKDIR /app

EXPOSE 3000
CMD ["sh", "/app/scripts/docker-entrypoint.sh"]
