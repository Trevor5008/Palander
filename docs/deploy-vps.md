# VPS deployment (HTTPS + mobile PWA)

Production path for **24/7 HTTPS** at `palander.trevorwerner.com` (or your `PALANDER_DOMAIN`): Caddy terminates TLS in front of the same stack as Docker **dogfood** (`web` nginx → `api` → `db` + daily `pg_dump` backups). The API and raw nginx ports are **not** published on the public internet when using the `prod` overlay.

For local dogfood on `:8080` without Caddy, see [`deploy/docker-dogfood.md`](deploy/docker-dogfood.md).

## Prerequisites

- Linux VPS (Ubuntu 22.04+ or similar) with Docker Engine and Compose v2
- Host firewall: allow **22** (SSH), **80**, **443**; do **not** expose Postgres (`5432`) or the FastAPI port (`8000`) publicly
- DNS control (Squarespace for `trevorwerner.com`)

## DNS (Squarespace)

Create an **A** record pointing your Palander hostname at the VPS public IPv4:

| Host | Type | Value |
|------|------|--------|
| `palander` | A | `<VPS_PUBLIC_IP>` |

Result: `palander.trevorwerner.com` → VPS. Allow a few minutes (up to an hour) for propagation before Caddy requests a Let’s Encrypt certificate.

## Secrets and env files

On the server, in the clone of this repo:

```bash
cp docker-compose.env.example docker-compose.env
```

Edit **`docker-compose.env`** for production (never commit this file):

| Variable | Production example |
|----------|-------------------|
| `POSTGRES_PASSWORD` | Strong unique password (applies only on **first** `pgdata` init; changing it later requires `ALTER USER` inside `db` or recreating the volume) |
| `JWT_SECRET` | 32+ random characters |
| `PALANDER_DOMAIN` | `palander.trevorwerner.com` |
| `CORS_ORIGINS` | `https://palander.trevorwerner.com` |
| `AUTH_COOKIE_SECURE` | `true` |
| `AUTH_COOKIE_SAMESITE` | `lax` |
| `BACKUP_RETAIN_COUNT` | `14` (optional) |

Optional app settings (Gemini, Hermes service token, **`ALLOW_SIGNUP`** / **`SIGNUP_INVITE_TOKEN`**) live in **`backend/.env`** on the VPS—the `api` container loads it via Compose `env_file`. Leave `ALLOW_SIGNUP=false` (default) on public hosts unless you intend to offer open registration; use `SIGNUP_INVITE_TOKEN` for invite-only accounts. Compose still overrides `DATABASE_URL` and the JWT/cookie variables from `docker-compose.env`.

## Deploy / upgrade

```bash
git pull
docker compose --env-file docker-compose.env \
  -f docker-compose.yml -f deploy/compose.prod.yml \
  --profile prod up -d --build
```

- Migrations run automatically on API start ([`backend/docker-entrypoint.sh`](../backend/docker-entrypoint.sh)).
- Caddy obtains and renews HTTPS certificates; state is stored in Docker volumes `caddy_data` and `caddy_config`.
- Only **Caddy** publishes host ports **80** and **443**; `api` and `web` stay on the internal Compose network.

### Health check

```bash
curl -sf "https://${PALANDER_DOMAIN:-palander.trevorwerner.com}/health"
```

## Backups

The `backup` service (included in `--profile prod`) writes compressed dumps to the `pgbackups` volume: `palander-YYYYMMDD-HHMMSS.sql.gz`.

List dumps:

```bash
docker compose --env-file docker-compose.env \
  -f docker-compose.yml -f deploy/compose.prod.yml \
  --profile prod run --rm backup ls -la /backups
```

Restore into the running `db` (stop traffic or restore to a fresh volume if replacing everything):

```bash
gunzip -c palander-20260101-120000.sql.gz | \
  docker compose --env-file docker-compose.env exec -T db \
  psql -U postgres -d palander
```

Adjust `-U` / `-d` to match `POSTGRES_USER` / `POSTGRES_DB` in `docker-compose.env`.

## Verification checklist (issue #57)

After DNS and deploy:

1. **HTTPS** — `curl -sf https://palander.trevorwerner.com/health` returns OK.
2. **Login cookie** — Sign in in the browser; DevTools → Application → Cookies: `palander_session` is **HttpOnly**, **Secure**, **SameSite=Lax**.
3. **PWA** — On mobile Safari/Chrome, “Add to Home Screen”; app opens standalone at `/`.
4. **Flows** — Smoke **Daily** (`/`), **Planning** (`/planning`), **Monthly** calendar and navigation.

## Rollback / debug on the VPS

- **Without Caddy** (temporary, exposes `:8080`): use `--profile dogfood` only and **do not** use `deploy/compose.prod.yml`; bind SSH tunnel for access, not public `:8080`, if possible.
- **Logs**: `docker compose ... logs -f caddy api web`

## Related

- [`deploy/Caddyfile`](../deploy/Caddyfile) — `reverse_proxy web:80`
- [`deploy/compose.prod.yml`](../deploy/compose.prod.yml) — clears published API/web ports