# Docker dogfood (24/7 Compose)

Runs the API, PostgreSQL (pgvector), nginx-served production frontend, and daily `pg_dump` backups. Browser auth uses an **HttpOnly session cookie** (same-origin via nginx); the API still accepts `Authorization: Bearer` for scripts and tests. User registration is off by default (`ALLOW_SIGNUP=false`); set `ALLOW_SIGNUP=true` or `SIGNUP_INVITE_TOKEN` on the API service to enable sign-up in the login UI.

## Prerequisites

- Docker with Compose v2
- Copy env defaults (optional but recommended for secrets):

```bash
cp docker-compose.env.example docker-compose.env
```

Edit `docker-compose.env` for production:

- Strong `JWT_SECRET` (32+ characters)
- `POSTGRES_PASSWORD` (and matching `DATABASE_URL` is derived in Compose for `api`)
- `AUTH_COOKIE_SECURE=true` when TLS terminates in front of nginx
- Optional `BACKUP_RETAIN_COUNT` (default `14` daily dumps kept)

`api` also reads [`backend/.env`](../../backend/.env) for Gemini and other app settings.

## Start

```bash
docker compose --env-file docker-compose.env --profile dogfood up -d --build
```

Open **http://&lt;host&gt;:8080** — static assets and `/auth`, `/tasks`, etc. are proxied to the API container on the Compose network.

Default local API-only dev stack is unchanged:

```bash
docker compose up -d --build --wait
```

That starts only `db` + `api` (no `dogfood` profile).

## Services

| Service | Profile   | Notes |
|---------|-----------|-------|
| `db`    | default   | `pgvector/pgvector:pg16`, `vector` extension on first init |
| `api`   | default   | FastAPI on host port `8000` |
| `web`   | `dogfood` | nginx → `dist/` + API reverse proxy, host port `8080` |
| `backup`| `dogfood` | `pg_dump` on start, then every 24h UTC |

Volumes: `pgdata` (database), `pgbackups` (compressed SQL dumps).

## Backups

Dumps: `/backups/palander-YYYYMMDD-HHMMSS.sql.gz` inside the `pgbackups` volume.

List from the host:

```bash
docker compose --profile dogfood run --rm backup ls -la /backups
```

Restore into a running `db` (adjust user/db from your env):

```bash
gunzip -c palander-20260101-120000.sql.gz | docker compose exec -T db psql -U postgres -d palander
```

## TLS / reverse proxy

Dogfood nginx listens on port 80 inside the stack. For **production HTTPS** on a VPS, use the in-repo **Caddy** `prod` profile instead of exposing `:8080` publicly: [`docs/deploy-vps.md`](../deploy-vps.md).

For ad hoc TLS in front of local dogfood, any reverse proxy can forward to **http://&lt;host&gt;:8080**; set `AUTH_COOKIE_SECURE=true` and use a strong `JWT_SECRET`.

## Health checks

```bash
curl -sf http://localhost:8080/health
curl -sf http://localhost:8000/health
```