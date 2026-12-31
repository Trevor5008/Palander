# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Docs showcase refresh** ([#56](https://github.com/Trevor5008/Palander/issues/56)): README architecture highlights; portfolio case study (Pal pipeline, pgvector, golden eval, MCP, mobile/PWA); demo anchor **2026-12-16** with bundled block, sleep, seeded diff manifest; Playwright capture for Pal, diff manifest, and mobile assets; walkthrough + CAPTURE metadata
- **User sign-up and tenant provisioning** ([#69](https://github.com/Trevor5008/Palander/issues/69)): gated `POST /auth/register` + `GET /auth/registration` (HttpOnly session cookie); `ALLOW_SIGNUP` / `SIGNUP_INVITE_TOKEN`; auto-provision canonical domains for new users; sign-in / create-account UI on `/login`; tenant isolation tests including `GET /agent/context`
- **Multi-activity bundled time blocks** ([#71](https://github.com/Trevor5008/Palander/issues/71)): one timed event as container with checklist tasks via `tasks.event_id`; `GET /events/{id}` `linked_tasks`, daily workspace `bundled_blocks`, EventModal activities panel, **Time blocks** execution section; Pal `linked_tasks` on events and runway excludes contained task estimates; timeline shows activity count without extra lanes
- **HEALTH domain, LIFE catch-all, and sleep blocks** ([#70](https://github.com/Trevor5008/Palander/issues/70)): migration **014** (`fitness` → `health`, seed `life` with `exclude_from_neglect`, `events.block_kind` sleep); neglect/budget rules; agent `sleep` snapshot and sleep-aware Pal prompts; frontend domains and EventModal block type
- **Dynamic Pal schedule horizon** ([#74](https://github.com/Trevor5008/Palander/issues/74)): Daily view passes `focus_date` into `GET /agent/context` and chat; context window is `focus_date ± AGENT_CONTEXT_LOOKBACK_DAYS / HORIZON_DAYS` (Planning still anchors on calendar today); README/data-flow notes
- **Event ↔ recurring task fulfillment** ([#77](https://github.com/Trevor5008/Palander/issues/77)): `POST /events` and agent event CREATE auto-complete exactly one matching same-day task (recurring uses occurrence scope); Pal normalizes recurring task completion ops
- **Pal voice prompting** ([#58](https://github.com/Trevor5008/Palander/issues/58)): toggle mic in Planning composer (Web Speech API) with live transcript into draft, permission/error fallback, and Vitest coverage
- **VPS HTTPS deployment (Caddy + prod Compose)** ([#57](https://github.com/Trevor5008/Palander/issues/57)): `deploy/Caddyfile`, `deploy/compose.prod.yml`, `prod` profile (Caddy 80/443 → `web`, no public `:8000`/`:8080`), API cookie/CORS env from `docker-compose.env`; [`docs/deploy-vps.md`](docs/deploy-vps.md)
- **Hermes ↔ Palander API + MCP** ([#35](https://github.com/Trevor5008/Palander/issues/35)): optional `PALANDER_SERVICE_TOKEN` + `PALANDER_SERVICE_USER_ID` with `X-API-Key` auth; `GET /agent/context`; persisted `staged_diff_batches` with `GET/POST/PATCH /agent/batches` (Pal chat + Hermes stage into diff manifest); stdio MCP server under [`mcp/palander/`](mcp/palander/)
- **Daily view declutter** ([#50](https://github.com/Trevor5008/Palander/issues/50)): ALL DAY band shows active unscheduled untimed tasks only (optional reveal of completed/event-linked); collapsible execution-pane sections with session-persisted state; objective activity `planned_task_count` includes same-day completed tasks
- **Hybrid syllabus retrieval for Pal** ([#30](https://github.com/Trevor5008/Palander/issues/30)): `planning_documents` / `planning_document_chunks` (Alembic 012, pgvector on Postgres), `POST/GET /agent/documents`, hybrid SQL+vector retrieval into `context.retrieved_chunks`, schedule **collision_warnings** on diff preview; Planning UI attach PDF / paste syllabus
- **24/7 Docker dogfood profile** ([#31](https://github.com/Trevor5008/Palander/issues/31)): Compose `dogfood` (`web` nginx on :8080, daily `pg_dump` backup sidecar), `pgvector/pgvector:pg16`, [`docs/deploy/docker-dogfood.md`](docs/deploy/docker-dogfood.md); HttpOnly session cookie auth for browsers (Bearer retained for tests)
- Pal agent **golden eval** harness (offline pytest fixtures, CI) ([#32](https://github.com/Trevor5008/Palander/issues/32))
- Mobile PWA shell, 72h task radar, energy highlighting ([#29](https://github.com/Trevor5008/Palander/issues/29))
- Dark-first design tokens, domain-tinted entry pills, Gochi Hand + Inter fonts, theme toggle (dark/light/system) ([#24](https://github.com/Trevor5008/Palander/issues/24))
- Frontend test foundation (Vitest, React Testing Library) with Daily execution occurrence-scoped complete workflow test; CI runs `npm test`
- [`docs/clean-checkout.md`](docs/clean-checkout.md) verified setup matrix; [`docs/dependency-audit.md`](docs/dependency-audit.md) npm/pip audit log
- Demo seed (`app.demo_seed`, `scripts/reset_demo.sh`), [`docs/demo/walkthrough.md`](docs/demo/walkthrough.md), README screenshots + GIF (PAL-S1-003)
- [`docs/portfolio-case-study.md`](docs/portfolio-case-study.md) — public engineering case-study source (PAL-S1-005)
- [`docs/planning/sprint-2-draft.md`](docs/planning/sprint-2-draft.md) — Sprint 2 Daily Workspace draft (grooming only, not loaded to Project)

### Changed

- **Daily view Pal workspace** ([#75](https://github.com/Trevor5008/Palander/issues/75)): desktop right column uses Daily execution / Pal tabs so chat gets full sidebar height; staged-proposal badge on Pal tab and **Open Pal** CTA on execution when batches are staged (mobile Schedule / Tasks / Pal unchanged)
- Planning Pal chat requests send `credentials: include` (no JWT in `localStorage`); `POST /auth/logout` clears session cookie
- `docs/data-flow.md` agent sequences updated for syllabus ingest and retrieval
- Dev/test default `JWT_SECRET` and `.env.example` match Docker Compose (32+ bytes) so PyJWT HS256 key-length warnings do not fire on pytest
- README: `npm ci`, Compose `--wait` + health smoke, links to verification docs; frontend lockfile updates from `npm audit fix` (high findings); Docker vs native prerequisites and Windows venv activation only for native backend

### Fixed

- **Daily schedule empty on first mount** ([#80](https://github.com/Trevor5008/Palander/issues/80)): stable date/range keys in `useEntriesRange` and ignore stale responses so today’s events load without changing days
- **Timeline overlapping events** ([#73](https://github.com/Trevor5008/Palander/issues/73)): concurrent timed events and tasks render in side-by-side lanes on day/week views (all blocks stay clickable); taller hour rows (`VISIBLE_HOUR_COUNT` 12)
- **Pal bundled multi-event prompts** ([#64](https://github.com/Trevor5008/Palander/issues/64)): system instructions decompose multi-clause timelines into one staged op per activity; golden eval for retrospective Uber + sleep pair
- **Pal completed time blocks** ([#63](https://github.com/Trevor5008/Palander/issues/63)): agent context tags tasks as today/overdue/upcoming; Pal may stage `create_event` plus matching `update_task` completion when logging finished work (not for future blocks)
- **Diff manifest staging order** ([#62](https://github.com/Trevor5008/Palander/issues/62)): staged-only fetch, newest-first list, scroll to top on new proposal; hide applied/dismissed from manifest
- **Mobile Pal chat composer** ([#60](https://github.com/Trevor5008/Palander/issues/60)): fix collapsed textarea when Pal pane opens from `display:none` (skip zero `scrollHeight`, `ResizeObserver` re-measure, `min-h-9`, 16px input on phones); cap workspace grid to `visualViewport` on phone; `h-dvh` shell; composer footer stretch alignment
- Syllabus embeddings: default `EMBEDDING_MODEL` to `gemini-embedding-001` (Google GenAI embed API; replaces invalid `text-embedding-004` id)
- Vitest on CI: use `pool: threads`, jsdom 24.x, and skip Tailwind in test mode to avoid fork-worker `undici` crashes on Node 20
- Remove erroneous `httpx2` from `requirements-dev.txt`; stop tracking `frontend/tsconfig.tsbuildinfo`

## [0.13.0] - 2026-10-28

### Added

- Recurring **tasks**: date-keyed occurrences (complete, move, skip) with `keep_overdue`, `skip_expired`, and `carry_forward` series policies
- Recurring **edit scopes** for events and tasks: this occurrence, this and future, or entire series (`scope` query on PATCH/DELETE)
- **Multi-objective** links per event/task within one domain (`objective_ids`, junction tables)
- Task **estimated duration** (minutes) in API and daily/weekly planning rollups
- Daily objective activity includes linked **event** occurrence counts and minutes; domain totals dedupe event minutes

### Changed

- `objective_id` replaced by `objective_ids[]` on events and tasks (migration **009**)
- `GET /tasks` and daily workspace expand recurring task series into occurrence rows
- **Daily execution** pane: **Completed today** collapsed by default; **Overdue** paginated (10 per page, “Show more”); scroll container layout so Today / Overdue / Completed sections do not overlap on long lists
- **Event modal**: recurring tasks use **Starting on** (series anchor) instead of a standalone due date; occurrence vs series edit scopes and recurrence fields aligned with events

## [0.12.0] - 2026-10-26

### Added

- Planning tabs: **Objectives** (with target dates), **Weekly review** (domain allocation, warnings, carry-forward), **Progress** (completed objectives and weekly activity)
- `GET /planning/weekly-review`, `GET /planning/progress`, `POST /planning/carry-forward`
- Event recurrence: daily, weekly, and monthly frequencies with `INTERVAL` (RRULE validation and expansion)
- [`docs/legacy-notes-export.md`](docs/legacy-notes-export.md) for archiving note data before upgrade from 0.11

### Changed

- README: core capabilities, local-only dev credentials, corrected setup links, version-neutral container pull example
- Expanded recurrence beyond weekly-only in Event modal and backend validators

### Removed

- Legacy note tables (`daily_notes`, `notes`) and note APIs (migration **008**); export endpoint removed after retirement — use 0.11 export before upgrading

## [0.11.0] - 2026-10-26

### Added

- **Planning** view (`/planning`): objectives grouped by domain with lifecycle status (`active`, `paused`, `completed`, `cancelled`)
- Task execution fields: `planned_for`, `due_at` (renamed from `due_date`), `status`, `completed_at`; required `domain_id`
- `GET /daily-workspace?date=` — Today, Overdue, Completed task sections plus domain coverage and objective activity
- Domain → optional Objective selectors on Event/Task modal with server-side link validation
- Daily execution pane replaces Markdown daily note and event-note workspace in the UI
- `GET /export/legacy-notes` for daily and contextual note export (tables and write APIs retained)
- [`docs/schema.md`](docs/schema.md) — PostgreSQL ER diagram (revision 007)

### Changed

- Product focus: Palander owns execution; note authoring removed from active UI (data preserved for export)
- Timeline: double-click or edit icon opens modal (no note-selection workspace)
- `GET /tasks` includes tasks when `planned_for` or `due_at` falls in the requested range

### Removed

- Daily note and event note / series history UI (backend routes unchanged)

## [0.10.0] - 2026-10-25

### Added

- Contextual event notes on Daily view: click timeline block to open event note tab (no route change)
- Per-occurrence notes on `notes.occurrence_start_at` with `GET`/`PUT /events/{id}/notes` and optimistic concurrency
- Recurring **Series history** stack via `GET /events/{id}/series-notes` (newest first)
- Timeline: single-click select, double-click or edit icon opens event modal
- Header Digital Clock: Digital clock displaying current time centered in header

## [0.9.0] - 2026-10-24

### Added

- Daily note workspace: Markdown-backed page per calendar day (`daily_notes` table)
- `GET` / `PUT /daily-notes/{date}` with optimistic concurrency (`if_updated_at`, 409 on conflict)
- Daily view split layout (timeline + note pane), autosave, edit/preview with GFM
- Default landing **Daily**; monthly grid at `/monthly`; shared `?date=` across Daily / Weekly / Monthly

## [0.8.0] - 2026-10-24

### Added

- PDF schedule import: `POST /schedule/parse-pdf` (in-memory, no file retention)
- FIU Schedule of Classes profile parser with per-course From/To dates and AM/PM times
- Import modal **Paste | Upload PDF** tabs, format help for PDF, provenance (filename + page)
- OCR-required response for scanned PDFs; TBA/asynchronous sections surfaced as format issues

## [0.7.0] - 2026-10-23

### Added

- Schedule parse: user-defined term start and repeat-until (recurrence cutoff); optional `format_hint` (auto, plain, csv)
- Composite schedule parser registry (heuristic + CSV/TSV table parser) with merge and confidence threshold
- OpenAI-compatible parser structured JSON schema output with composite fallback
- Import preview: edit weekdays, times, per-row series end; client validation before import

## [0.6.0] - 2026-10-22

### Added

- Weekly recurring event series with IANA timezone, RRULE, and recurrence end boundary
- Server-side occurrence expansion in `GET /events` for month/week/day views
- Manual weekly recurrence controls in the event modal (weekdays, repeat-until, timezone)
- Schedule ingestion: `POST /schedule/parse` and `POST /schedule/import` with preview-first workflow
- Provider-neutral `ScheduleParser` with OpenAI-compatible adapter and heuristic fallback
- Import schedule UI on the calendar view with editable candidate review

### Changed

- Editing or deleting a recurring event applies to the entire series (single-occurrence edits deferred)

## [0.5.0] - 2026-10-21

### Added

- Multi-day events: separate start/end dates in the event modal (end date defaults to start date)
- Event list API returns events that **overlap** the requested range (not only those starting in range)
- Shared overlap helpers and per-day clipped rendering for timed events on daily and weekly views
- `AddEntryButton` for consistent add actions across calendar, daily, and weekly views

### Changed

- Monthly, weekly, and daily views show events on every date they overlap; tasks remain single due date
- Calendar month grid uses cell borders instead of gray gap gutters
- Event modal title uses a bordered input; empty month cells are clickable to create an event on that day

### Removed

- Unused `WeekStrip` component (weekly view uses `WeekTimeline`)

## [0.4.0] - 2026-08-26

### Added

- Weekly view with week strip day picker and reused daily timeline for the selected date
- Shared frontend hooks: `useEntriesRange`, `useEventTaskModal`, `useDomains`
- Shared components: `DateNavBar`, `WeekStrip`, `AllDayRow`, `DayTimeline`
- Domain color coding for events and tasks across calendar, daily, and weekly views
- All-day event row on daily and weekly views
- Calendar month navigation (prev/next/today) with refetch on range change

### Changed

- Refactored DailyView and CalendarView to use shared fetch/modal/timeline utilities

## [0.3.0] - 2026-08-18

### Added

- JWT authentication (`POST /auth/login`, `GET /auth/me`); all resource routes require Bearer token
- Full Domain and Objective CRUD APIs with validation and pytest coverage (44 tests)
- Backend Dockerfile with automatic Alembic migrations on startup
- Docker Compose stack (`db` + `api`) for local development
- GitHub Actions CI: pytest, frontend build, and compose smoke test
- GitHub Actions release workflow publishing backend image to `ghcr.io/trevor5008/palander-api`
- Frontend login page, route guard, and JWT storage in `localStorage`

### Changed

- Resource APIs no longer accept `user_id` query params or create payloads; ownership is derived from the JWT
- README documents Docker Compose workflow and CI/CD pipelines

## [0.2.0] - 2026-08-17

### Added

- Event and Task Pydantic schemas and full CRUD REST API (`/events`, `/tasks`, `/domains`)
- Alembic seed migration for dev user (`user_id=1`) and domain pillars
- Frontend API client, TypeScript types, and form-to-API mappers
- Calendar and daily views fetch and display persisted events and tasks; click to edit
- EventModal wired for create, update, and delete with domain lookup and linked-event dropdown
- Data flow architecture and sequence diagrams in README and [`docs/data-flow.md`](docs/data-flow.md)

## [0.1.0] - 2026-07-21

### Added

- Anki-style daily view with date navigation, weekday header, and 16-hour scrollable timeline
- Minute-accurate current-time indicator anchored at 25% of the viewport
- Event/Task CRUD modal (Headless UI) opened from the daily view toolbar
- Domain constants (career, fitness, finances, school) and date/time helpers
- CRUD modal design documentation and screenshot in README

### Changed

- Daily timeline uses viewport-fitted row heights and scroll anchoring on the current time
- Replaced hour-level current-time indicator with minute-level positioning

## [0.0.2] - 2026-07-21

### Changed

- Redesigned backend schema around domains and objectives (int IDs, RRULE recurrence)
- Rewrote initial Alembic migration and added Pydantic schemas for domain and objective

### Added

- Event modal wireframe and rudimentary frontend implementation

## [0.0.1] - 2026-07-21

### Added

- Project scaffold: FastAPI backend, Vite + React frontend, PostgreSQL via SQLAlchemy/Alembic
- Calendar and daily view placeholders, CORS wiring, and development setup docs
- Database schema design and README documentation

[Unreleased]: https://github.com/Trevor5008/Palander/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/Trevor5008/Palander/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Trevor5008/Palander/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Trevor5008/Palander/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Trevor5008/Palander/compare/v0.0.2...v0.1.0
[0.0.2]: https://github.com/Trevor5008/Palander/compare/v0.0.1...v0.0.2
[0.0.1]: https://github.com/Trevor5008/Palander/releases/tag/v0.0.1
