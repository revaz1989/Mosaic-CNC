#!/usr/bin/env bash
set -euo pipefail

# Nightly logical backup of the PostgreSQL database (pg_dump custom format).
# Intended to run from the deployment directory on the Hetzner server.

BACKUP_DIR="${BACKUP_DIR:-/opt/stone-mosaic-erp/backups/postgres}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="${BACKUP_DIR}/stone_mosaic_erp_${TIMESTAMP}.dump"

mkdir -p "$BACKUP_DIR"

cd /opt/stone-mosaic-erp

docker compose --env-file .env.production -f compose.prod.yml exec -T db \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc >"$FILE"

sha256sum "$FILE" >"${FILE}.sha256"
find "$BACKUP_DIR" -type f -mtime +"$RETENTION_DAYS" -delete

echo "Backup complete: $FILE"
