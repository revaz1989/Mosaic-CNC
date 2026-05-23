#!/usr/bin/env bash
set -euo pipefail

# Restore a pg_dump custom-format backup into the running database.
# DESTRUCTIVE: overwrites existing data. Confirm with the owner first.
#
# Usage: ./scripts/restore-postgres.sh /path/to/backup.dump

if [ "${1:-}" = "" ]; then
  echo "Usage: $0 <backup.dump>" >&2
  exit 1
fi

DUMP_FILE="$1"
if [ ! -f "$DUMP_FILE" ]; then
  echo "Backup file not found: $DUMP_FILE" >&2
  exit 1
fi

cd /opt/stone-mosaic-erp

echo "Restoring $DUMP_FILE into database $POSTGRES_DB ..."
docker compose --env-file .env.production -f compose.prod.yml exec -T db \
  pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner <"$DUMP_FILE"

echo "Restore complete."
