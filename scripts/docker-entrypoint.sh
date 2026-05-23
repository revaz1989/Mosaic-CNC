#!/bin/sh
set -e

# Apply any pending database migrations, then start the app. Safe for a
# single-replica deployment. The first admin is created separately via:
#   docker compose --env-file .env.production -f compose.prod.yml run --rm app pnpm db:seed
echo "[entrypoint] Applying database migrations..."
pnpm prisma migrate deploy

echo "[entrypoint] Starting Next.js..."
exec pnpm start
