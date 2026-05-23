# Stone Mosaic ERP

Web-based CRM/ERP for a CNC waterjet stone-mosaic workshop. Bilingual (Georgian / English), role-based, deployable to a Hetzner VPS over HTTPS with Docker Compose.

Stack: Next.js 16 (App Router) · React 19 · TypeScript · PostgreSQL 18 · Prisma 7 (pg driver adapter) · next-intl · Argon2id sessions · Tailwind CSS 4 · Caddy.

## Phase status

- **Phase 0 — Foundation: shipped.** Auth (Argon2id + HttpOnly sessions), RBAC, ka/en i18n, app shell, dashboard, user management, health endpoint, Docker/Caddy deploy, CI.
- Phase 1 (slab inventory), Phase 2 (patterns + costing), Phase 3 (production), Phase 4 (CRM): the database schema for all phases exists; UI/logic ships incrementally.

## Local development (Windows / WSL2 / macOS / Linux)

Prerequisites: Node 24, pnpm 10+, Docker.

```bash
pnpm install
cp .env.example .env            # adjust if needed (dev secrets are pre-filled)
docker compose -f compose.dev.yml up -d   # local Postgres on 127.0.0.1:55432
pnpm prisma migrate deploy      # apply migrations
pnpm db:seed                    # create the bootstrap admin
pnpm dev                        # http://localhost:3000  -> /ka
```

Default admin: `admin@example.com` / `change-me-immediately` (forced password change on first login).

Useful scripts:

```bash
pnpm verify        # db:generate + typecheck + lint + test + build (run before pushing)
pnpm typecheck
pnpm lint
pnpm test
pnpm db:studio     # Prisma Studio
pnpm db:migrate    # create a new migration in dev
```

> The dev Postgres is published on host port **55432** (not 5432) to avoid Windows reserved-port conflicts. Change `DB_HOST_PORT` in `.env` if needed.

## Production deployment (Hetzner)

See the full hardening/runbook in `stone_mosaic_erp_ai_coding_agent_implementation_guide.md`. Short version, on the server:

```bash
sudo mkdir -p /opt/stone-mosaic-erp && sudo chown "$USER" /opt/stone-mosaic-erp
cd /opt/stone-mosaic-erp
git clone <repo> .
cp .env.production.example .env.production
nano .env.production        # set DOMAIN, DATABASE_URL, secrets (openssl rand -base64 48)

docker compose --env-file .env.production -f compose.prod.yml up -d --build
# The app container runs `prisma migrate deploy` automatically on start.

# One-time: create the first admin
docker compose --env-file .env.production -f compose.prod.yml run --rm app pnpm db:seed
```

Caddy obtains HTTPS automatically for `$DOMAIN`. PostgreSQL is on an internal-only Docker network and is never exposed publicly. Open only ports 80/443 (+ SSH) on the Hetzner firewall.

### Updating

```bash
cd /opt/stone-mosaic-erp && git pull
docker compose --env-file .env.production -f compose.prod.yml up -d --build
```

## Backups

Nightly logical backups + retention:

```bash
# crontab -e
15 2 * * * cd /opt/stone-mosaic-erp && BACKUP_DIR=/opt/stone-mosaic-erp/backups/postgres \
  POSTGRES_USER=stone_mosaic POSTGRES_DB=stone_mosaic_erp \
  ./scripts/backup-postgres.sh >> backups/backup.log 2>&1
```

Restore (destructive — confirm first): `./scripts/restore-postgres.sh <backup.dump>`.

Copy backups off-server (Hetzner Storage Box / restic / Borg). Test a restore monthly.

## Health

`GET /api/health` → `{ "ok": true, "database": "ok", ... }` (200 when healthy, 503 otherwise).

## Security notes

- Passwords: Argon2id + server-side pepper. Session tokens stored only as SHA-256 hashes; cookies are HttpOnly, SameSite=Lax, Secure in production.
- RBAC enforced server-side on every mutation; UI hiding is convenience only.
- Optimistic concurrency (`version`) on editable inventory records (Phase 1+).
- Never commit `.env*`. Generate production secrets with `openssl rand -base64 48`.
