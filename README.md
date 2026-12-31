# Palander

Palander is a personal **execution planner**: organize work by **Domains** and **Objectives**, run your day with **Tasks** and calendar **Events**, and review progress in **Planning** without turning the app into a general-purpose notes vault.

**Status:** Active development ([`CHANGELOG.md`](CHANGELOG.md)).

[![Version](https://img.shields.io/badge/version-0.13.0-blue)](CHANGELOG.md)
[![Python](https://img.shields.io/badge/Python-3.12+-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)

## Core capabilities

- **Daily execution** — day timeline (timed events/tasks in overlap **lanes**, taller hour rows) plus Today / Overdue / Completed sections (overdue pagination, completed collapsed) with domain and objective context
- **Planning** — objectives by domain, weekly domain allocation review, carry-forward, and progress history; **Pal** chat (optional voice-to-text), diff manifest, and syllabus attach
- **Calendar views** — daily, weekly, and monthly grids with domain-colored entries; concurrent timed blocks stay side-by-side and clickable on day/week timelines
- **Recurring events and tasks** — daily, weekly, or monthly patterns with custom intervals (RRULE-backed); per-occurrence complete, move, skip, and edit scopes
- **Schedule import** — paste or PDF import for recurring class schedules (FIU profile)
- **Multi-tenant auth** — per-user schedules (`user_id` on all resources); optional gated sign-up (`ALLOW_SIGNUP` or invite token) with starter domains provisioned on register ([#69](https://github.com/Trevor5008/Palander/issues/69))

## Demo

Palander has **no public hosted demo** — run it locally ([`docs/clean-checkout.md`](docs/clean-checkout.md)), then seed synthetic data:

```bash
./scripts/reset_demo.sh
cd frontend && npm ci && npm run dev
```


[![Daily execution (hero)](docs/demo/images/hero.png)](docs/demo/walkthrough.md)

| View | Screenshot |
|------|------------|
| [Walkthrough + GIF](docs/demo/walkthrough.md) | [`walkthrough.gif`](docs/demo/images/walkthrough.gif) |
| Planning (objectives) | [`planning.png`](docs/demo/images/planning.png) |
| Pal (Planning) | [`pal-planning.png`](docs/demo/images/pal-planning.png) |
| Diff manifest | [`diff-manifest.png`](docs/demo/images/diff-manifest.png) |
| Recurring task modal | [`recurrence.png`](docs/demo/images/recurrence.png) |
| Schedule import (paste) | [`schedule-import.png`](docs/demo/images/schedule-import.png) |
| Mobile daily | [`mobile-daily.png`](docs/demo/images/mobile-daily.png) |
| Mobile monthly | [`mobile-month.png`](docs/demo/images/mobile-month.png) |

Default UI theme is **dark**; use the header control for light or system. Re-capture demo media after theme changes ([`docs/demo/CAPTURE.md`](docs/demo/CAPTURE.md)). Demo anchor date: **`2026-12-16`** ([`backend/fixtures/demo/profile.json`](backend/fixtures/demo/profile.json)).

Engineering narrative (portfolio source): [`docs/portfolio-case-study.md`](docs/portfolio-case-study.md).

### Architecture highlights (interim sprint)

| Area | Behavior | Evidence |
|------|----------|----------|
| **Pal co-pilot** | Bounded schedule context → Gemini chat → `ScheduleDiffBatch`; preview/commit in UI diff manifest | [`docs/data-flow.md`](docs/data-flow.md#agent-chat--schedule-diff-interim) |
| **Syllabus RAG** | PDF/paste ingest, pgvector hybrid retrieval into chat context | [`docs/schema.md`](docs/schema.md), migration 012 |
| **Golden eval** | Offline JSON fixtures for agent parse/shape; CI `pytest` (no live API keys) | [`docs/testing/agent-golden-eval.md`](docs/testing/agent-golden-eval.md) |
| **Hermes MCP** | stdio tools read context and stage batches; commits only in Palander UI | [`mcp/palander/README.md`](mcp/palander/README.md) |
| **Mobile PWA** | Installable shell; monthly dot grid on phones; online-only API | [`docs/demo/walkthrough.md`](docs/demo/walkthrough.md) § Mobile |
| **Telemetry** | Energy check-in, 72h task radar, domain neglect badges | [`docs/data-flow.md`](docs/data-flow.md) |

## Table of contents

- [Design](#design)
- [Data flow](#data-flow)
- [Tech Stack](#tech-stack)
- [Versioning](#versioning)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
  - [Tests and lint checks](#tests-and-lint-checks)
- [CI/CD](#cicd)
- [License](#license)

## Design

Routes: **Daily** `/`, **Planning** `/planning` (live objectives board + Pal/diff shell), **Weekly** `/weekly`, **Monthly** `/monthly` (optional shared `?date=YYYY-MM-DD`). The frontend is a **minimal PWA** (manifest + service worker for home-screen install); API traffic stays online-only.

| Doc | Contents |
|-----|----------|
| [`schema.md`](docs/schema.md) | PostgreSQL ER diagram |
| [`data-flow.md`](docs/data-flow.md) | API and UI data paths |
| [`legacy-notes-export.md`](docs/legacy-notes-export.md) | Pre-0.12 note archive (if upgrading from 0.11) |
| [`clean-checkout.md`](docs/clean-checkout.md) | Verified setup from a clean clone |
| [`dependency-audit.md`](docs/dependency-audit.md) | npm / pip audit summary and accepted residual risk |
| [`demo/walkthrough.md`](docs/demo/walkthrough.md) | Seeded demo, screenshots, and capture notes |
| [`portfolio-case-study.md`](docs/portfolio-case-study.md) | Evidence-linked engineering case study (portfolio source) |
| [`planning/sprint-2-draft.md`](docs/planning/sprint-2-draft.md) | Sprint 2 Daily Workspace draft (not committed to GitHub issues) |
| [`planning/interim-2026-12-agent-shell.md`](docs/planning/interim-2026-12-agent-shell.md) | Interim Planning Pal UI shell (Dec 2026) |

Release history: [`CHANGELOG.md`](CHANGELOG.md).

## Data flow

The React UI talks to FastAPI with **cookie session auth** (and Bearer JWT in tests/scripts). See [`docs/data-flow.md`](docs/data-flow.md).

## Tech Stack

Backend: FastAPI, SQLAlchemy, Alembic, PostgreSQL. Frontend: React, TypeScript, Vite, Tailwind CSS, Headless UI.

## Versioning

Version in [`VERSION`](VERSION) (currently **0.13.0**). Backend `/health` and OpenAPI expose the same value.

## Project structure

- `backend/` — FastAPI API, models, Alembic migrations
- `frontend/` — Vite UI: **Daily**, **Planning**, **Weekly**, and **Monthly** views; timeline layout in `src/utils/eventLaneLayout.ts`, `DayTimeline` / `WeekTimeline`
- `docs/` — schema, data-flow, design artifacts
- `docker-compose.yml` — PostgreSQL + API for local development
- `scripts/reset_demo.sh` — reset Compose volumes and seed recruiter demo data
- `scripts/test-backend.sh` — backend pytest (bootstraps `backend/.venv` on first run)

## Getting started

### Prerequisites

**Typical setup:** [Docker](#docker-recommended) + Node.js/npm (API and PostgreSQL in Compose; frontend on the host).

**Optional:** [native backend](#backend-native) if you want `uvicorn --reload` outside a container — requires Python 3.12+ and PostgreSQL.

**PostgreSQL only (for native backend):**

```bash
docker run --name palander-db \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=palander \
  -p 5432:5432 \
  -d postgres:16
```

### Docker (recommended)

Same commands on macOS, Linux, Windows (PowerShell), or WSL.

```bash
cp backend/.env.example backend/.env   # optional; enables GEMINI chat + shared app config
docker compose up -d --build --wait
curl -sf http://localhost:8000/health
```

On Windows PowerShell, use `curl.exe -sf` if `curl` is aliased to `Invoke-WebRequest`.

The API service loads [`backend/.env`](backend/.env) via Compose `env_file` and overrides `DATABASE_URL` to use the `db` service. JWT/CORS defaults match [`backend/.env.example`](backend/.env.example) when the file is absent (e.g. CI).

API: http://localhost:8000 (migrations run on startup). Then start the [frontend](#frontend).

Step-by-step verification: [`docs/clean-checkout.md`](docs/clean-checkout.md).

### Dogfood deploy (24/7)

Full stack (pgvector DB, API, nginx frontend, daily backups) uses the Compose **`dogfood`** profile so CI and local API-only workflows stay on default `docker compose up`:

```bash
cp docker-compose.env.example docker-compose.env   # set JWT_SECRET, passwords, etc.
docker compose --env-file docker-compose.env --profile dogfood up -d --build
```

UI: http://localhost:8080. Details and backups: [`docs/deploy/docker-dogfood.md`](docs/deploy/docker-dogfood.md). **Production HTTPS (VPS + PWA):** [`docs/deploy-vps.md`](docs/deploy-vps.md).

### Tests and lint checks

| Scope | Command | Notes |
|-------|---------|--------|
| Backend | `./scripts/test-backend.sh` | SQLite in-memory; **does not use Docker**. First run installs Python deps into `backend/.venv` automatically. Do not run bare `pytest` from the repo root — that picks up system Python and misses FastAPI. Includes **Pal agent golden eval** (`backend/tests/fixtures/agent_golden/`, marker `agent_golden`) — no `GEMINI_API_KEY` required. |
| Frontend | `cd frontend && npm test` | Vitest; `npm run test:watch` for watch mode |
| Frontend build | `cd frontend && npm run build` | Typecheck + production bundle |

CI runs the same backend and frontend checks (see [CI/CD](#cicd)).

### Backend (native)

Skip if the API runs in [Docker](#docker-recommended). With Postgres available (see [Prerequisites](#prerequisites)):

```bash
cd backend
cp .env.example .env
pip install -r requirements-dev.txt   # use your preferred Python 3.12+ environment
alembic upgrade head
uvicorn app.main:app --reload
```

For parity with CI before opening a PR: `./scripts/test-backend.sh` from the repo root.

**Planning Pal chat:** set `GEMINI_API_KEY` and `AGENT_CHAT_MODEL` in `backend/.env` (Google AI Studio) to enable `POST /agent/chat`. See [`backend/.env.example`](backend/.env.example).

**Pal schedule context (what Pal can see in one chat):** On **Planning** (`/planning`), Pal loads a bounded window around **today** — by default the last 7 days through the next 14 days (`AGENT_CONTEXT_LOOKBACK_DAYS` / `AGENT_CONTEXT_HORIZON_DAYS` in `backend/.env`). On **Daily** (`/`), Pal anchors that same-sized window on the **date you have open**, including past days you are reviewing. Pal can still **stage** create/update/delete proposals for any calendar date you ask for; to **inspect** events or tasks far in the future (or on a day outside the loaded window), open that date on Daily so Pal’s context follows, or use the Hermes MCP list-events/tasks tools. Details: [`docs/data-flow.md`](docs/data-flow.md#agent-chat--schedule-diff-interim).

### Frontend

```bash
cd frontend
npm ci
cp .env.example .env
npm run dev
```

Use `npm install` only when changing `package.json`; otherwise prefer `npm ci` for a lockfile-accurate install.

Dev server: http://localhost:5173 → API at `VITE_API_URL` (default http://localhost:8000). Unit tests: [Tests and lint checks](#tests-and-lint-checks).

**Local development credentials only** — seeded user `dev` / `dev` (from Alembic seed migration). Do **not** use these in deployed environments; set a strong `JWT_SECRET` and disable or tightly gate public registration.

After login or register in the browser, the API sets an **HttpOnly session cookie**; dev (`localhost:5173` → API) and dogfood (same-origin via nginx) send `credentials: include` on fetch. Scripts and tests may still use `Authorization: Bearer <jwt>`.

### Authentication and sign-up

| Endpoint | Purpose |
|----------|---------|
| `POST /auth/login` | Username + password → session cookie |
| `POST /auth/logout` | Clear session cookie |
| `GET /auth/me` | Current user (requires session or Bearer) |
| `GET /auth/registration` | Public: `mode` is `disabled`, `open`, or `invite` (drives login UI) |
| `POST /auth/register` | Create account + provision domains → session cookie (gated) |

**Registration gating** ([`backend/.env.example`](backend/.env.example)):

| `ALLOW_SIGNUP` | `SIGNUP_INVITE_TOKEN` | Who can register |
|----------------|----------------------|------------------|
| `true` | (ignored) | Anyone (open sign-up) |
| `false` | set | Only callers with matching `invite_token` in JSON body |
| `false` | unset | Nobody (`403`; default for production) |

New accounts receive domains `career`, `health`, `finances`, `school`, and `life` (`life` excluded from neglect telemetry). API routes scope data by authenticated `user_id`; see [`docs/data-flow.md`](docs/data-flow.md#authentication-and-tenancy).

To try sign-up locally: set `ALLOW_SIGNUP=true` in `backend/.env`, restart the API, open `/login` → **Create account**.

## CI/CD

**CI** (`.github/workflows/ci.yml`): backend `pytest` (includes Pal [agent golden eval](docs/testing/agent-golden-eval.md)), frontend `npm test` and build, Docker smoke test.

**Release** (tag `v*.*.*`): publishes `ghcr.io/trevor5008/palander-api` images.

```bash
docker pull ghcr.io/trevor5008/palander-api:$(cat VERSION)
```

Private repos: `docker login ghcr.io` with a PAT that has `read:packages`. Use a `JWT_SECRET` of at least 32 bytes in production.

## License

[MIT](LICENSE) — Copyright (c) 2026 Trevor C Werner
