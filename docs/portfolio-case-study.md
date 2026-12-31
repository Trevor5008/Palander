# Palander — engineering case study (source)

Concise, evidence-linked narrative for a future portfolio page. Repository version **0.13.0** ([`VERSION`](../VERSION)); interim sprint features are documented under **Unreleased** in [`CHANGELOG.md`](../CHANGELOG.md). Showcase refresh: [GitHub #56](https://github.com/Trevor5008/Palander/issues/56).

**Evidence convention:** Technical claims below point to implementation, tests, documentation, or captured visuals in this repo—not to memory or commit archaeology.

## Problem and intended user

- Palander is a personal **execution planner**: organize work by **Domains** and **Objectives**, run the day with **Tasks** and calendar **Events**, and review progress in **Planning**—without becoming a general-purpose notes vault ([`README.md`](../README.md)).
- The primary intended user is a **solo operator** balancing engineering, coursework, and portfolio work (`career`, `school`, `health`, etc. in the seeded demo). Demo content is **synthetic** only ([`backend/app/demo_seed.py`](../backend/app/demo_seed.py), [`docs/demo/walkthrough.md`](demo/walkthrough.md)).

## Execution vs knowledge (Obsidian boundary)

### Current behavior

- **Palander owns** dated execution state: calendar blocks, due/overdue tasks, recurrence exceptions, bundled time-block checklists, and planning rollups ([`docs/data-flow.md`](data-flow.md)).
- **Version 0.12** removed in-app daily and per-event **notes** tables and APIs; upgraders export note data from 0.11 first ([`CHANGELOG.md`](../CHANGELOG.md) §0.12.0, [`docs/legacy-notes-export.md`](legacy-notes-export.md)).
- Long-form knowledge (e.g. Obsidian) stays **external** ([`docs/data-flow.md`](data-flow.md) — Not wired yet).

## Role and ownership

- **Sole human product and engineering owner:** Trevor C Werner (copyright holder, [`LICENSE`](../LICENSE)).

## Authentication and tenancy

- Browsers use **HttpOnly session cookies** after `POST /auth/login` or gated `POST /auth/register`; scripts/tests may use Bearer JWT or service `X-API-Key` ([`README.md`](../README.md#authentication-and-sign-up), [#69](https://github.com/Trevor5008/Palander/issues/69)).
- Every resource row carries `user_id`; cross-tenant access returns **404** ([`docs/schema.md`](schema.md), [`backend/tests/test_tenant_isolation.py`](../backend/tests/test_tenant_isolation.py)).
- Schema through Alembic **014** (`health` / `life` domains, sleep `block_kind`, staged batches, planning documents).

## Architecture and data flow

- **Stack:** React 19 (Vite) PWA UI → cookie session → FastAPI → SQLAlchemy → PostgreSQL 16 with **pgvector** for syllabus chunks ([`README.md`](../README.md#tech-stack), [`docker-compose.yml`](../docker-compose.yml)).
- **Canonical diagrams:** [`docs/data-flow.md`](data-flow.md).
- **Integration surfaces:** [`frontend/src/api.ts`](../frontend/src/api.ts); routers under [`backend/app/routers/`](../backend/app/routers/); models under [`backend/app/models/`](../backend/app/models/).

```mermaid
flowchart LR
  UI[React_Planning_Daily]
  API[FastAPI_agent_routes]
  Ctx[Context_assembler]
  LLM[Gemini_chat]
  Diff[ScheduleDiff_preview_commit]
  DB[(PostgreSQL_pgvector)]
  MCP[Hermes_MCP_stdio]
  UI -->|cookie_session| API
  MCP -->|X_API_Key_stage_only| API
  API --> Ctx --> LLM
  LLM -->|proposed_batch| Diff
  API --> DB
  Ctx -->|hybrid_retrieval| DB
```

## Pal agent pipeline

### Current behavior

- **`GET /agent/context`** — deterministic, bounded window (`focus_date` on Daily; today on Planning; env `AGENT_CONTEXT_LOOKBACK_DAYS` / `HORIZON_DAYS`) including domains, objectives, tasks/events, energy, runway, neglect telemetry, sleep snapshot ([#74](https://github.com/Trevor5008/Palander/issues/74), [#70](https://github.com/Trevor5008/Palander/issues/70)).
- **`POST /agent/chat`** — assembles context, optionally merges **hybrid syllabus retrieval**, calls Google Gemini, parses JSON into `reply` + `ScheduleDiffBatch` operations ([`backend/app/services/agent_chat.py`](../backend/app/services/agent_chat.py), [`backend/app/agent_chat/response.py`](../backend/app/agent_chat/response.py)).
- **Safety boundary** — chat does not write tasks/events directly. Proposals are stored in **`staged_diff_batches`**, previewed via [`preview_schedule_diff`](../backend/app/services/schedule_diff.py) (including **collision_warnings**), then applied through **`commit_schedule_diff`** from the UI diff manifest ([#35](https://github.com/Trevor5008/Palander/issues/35)).
- **Bundled blocks** — Pal and daily workspace understand `tasks.event_id` containers ([#71](https://github.com/Trevor5008/Palander/issues/71)).

### Golden evaluation (offline)

- Parametrized pytest over JSON fixtures in [`backend/tests/fixtures/agent_golden/`](../backend/tests/fixtures/agent_golden/) — validates parse shape and operation expectations without live Gemini ([#32](https://github.com/Trevor5008/Palander/issues/32), [`docs/testing/agent-golden-eval.md`](testing/agent-golden-eval.md)).
- CI runs the full backend suite including golden cases ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)).

### Hermes MCP bridge

- stdio MCP server [`mcp/palander/`](../mcp/palander/) calls the API with `PALANDER_SERVICE_TOKEN`; tools list context and **stage** batches only—**no** auto-commit ([#35](https://github.com/Trevor5008/Palander/issues/35), [`mcp/palander/README.md`](../mcp/palander/README.md)).

## Syllabus retrieval (pgvector)

- `planning_documents` / `planning_document_chunks` (migration **012**); embeddings on Postgres, JSON fallback in SQLite tests ([#30](https://github.com/Trevor5008/Palander/issues/30)).
- Planning UI attach PDF or paste; retrieved chunks appear in agent context and inform staged proposals ([`docs/data-flow.md`](data-flow.md)).

## Relational and recurrence decisions

### Relational model

- Objectives belong to a domain; tasks and events require a domain; multi-objective links via junction tables ([`docs/schema.md`](schema.md)).
- Link consistency: [`backend/app/services/link_validation.py`](../backend/app/services/link_validation.py).

### Recurring events and tasks

- RRULE series with `scope` (`occurrence` | `future` | `series`) for edits; task occurrences in **`task_occurrences`** with overdue policies ([`docs/data-flow.md`](data-flow.md) — Recurrence).
- Tests: [`backend/tests/test_events_recurring.py`](../backend/tests/test_events_recurring.py), [`backend/tests/test_tasks.py`](../backend/tests/test_tasks.py).

### Daily workspace aggregation

- `GET /daily-workspace` — timeline, bundled blocks, Today / Overdue / Completed ([`backend/app/routers/daily_workspace.py`](../backend/app/routers/daily_workspace.py)).
- Frontend: [`frontend/src/components/DailyExecutionPane.test.tsx`](../frontend/src/components/DailyExecutionPane.test.tsx).

## Mobile PWA and execution telemetry

- **PWA** — web manifest + service worker for install; API remains online-only ([#29](https://github.com/Trevor5008/Palander/issues/29)).
- **Phone layouts** — Daily Schedule/Tasks/Pal tabs; monthly **dot grid** via [`MobileMonthView`](../frontend/src/components/Calendar/MobileMonthView.tsx).
- **Energy** — `POST /energy-logs` / header check-in; **72h radar** and domain neglect badges share telemetry services ([`docs/data-flow.md`](data-flow.md)).

## Tradeoffs and rejected scope

- **Notes retired (0.12)** — smaller execution surface ([`CHANGELOG.md`](../CHANGELOG.md) §0.12.0).
- **Explicit recurrence scopes** — more UI/API complexity, unambiguous edits ([`docs/data-flow.md`](data-flow.md)).
- **Schedule import** — FIU-oriented product profile; **demo fixtures are generic** ([`backend/fixtures/demo/`](../backend/fixtures/demo/)).
- **Diff manifest required for writes** — agent and MCP cannot silently mutate production schedules.

## Visual and walkthrough evidence

- **No public hosted demo** — run locally ([`docs/clean-checkout.md`](clean-checkout.md)), `./scripts/reset_demo.sh`, anchor **`2026-12-16`** ([`docs/demo/walkthrough.md`](demo/walkthrough.md)).
- Assets: [`docs/demo/images/`](demo/images/) — hero, planning, Pal, diff manifest, recurrence, import, mobile views, [`walkthrough.gif`](demo/images/walkthrough.gif).
- Capture procedure: [`docs/demo/CAPTURE.md`](demo/CAPTURE.md).
- Dark-first UI ([#24](https://github.com/Trevor5008/Palander/issues/24), [#23](https://github.com/Trevor5008/Palander/issues/23) showcase goals superseded by [#56](https://github.com/Trevor5008/Palander/issues/56)).

## Setup, tests, CI, and release

| Area | Evidence |
|------|----------|
| Reproducible setup | [`docs/clean-checkout.md`](clean-checkout.md) |
| Dogfood / VPS deploy | [`docs/deploy/docker-dogfood.md`](deploy/docker-dogfood.md), [`docs/deploy-vps.md`](deploy-vps.md) |
| Backend tests + golden eval | `./scripts/test-backend.sh` |
| Frontend tests + build | `cd frontend && npm test && npm run build` |
| Demo seed | [`backend/app/demo_seed.py`](../backend/app/demo_seed.py) |

### Deferred release work

- **PAL-S1-004 ([#18](https://github.com/Trevor5008/Palander/issues/18))** — first verified public `v*.*.*` tag, GHCR publish, GitHub Release. Do not claim a published consumer image until #18 completes.

### Release status as of December 2026 (interim sprint)

- **Pending:** No verified `v*.*.*` release tag; Unreleased changelog items ship on `main` until #18.

## Limitations and deferred work

### Current limitations

- PDF schedule import does not OCR scanned PDFs; reminders not exposed in UI ([`docs/data-flow.md`](data-flow.md)).
- Frontend unit coverage is intentionally narrow; broader UI regression uses demo capture and backend tests.
- Pal chat requires operator-provided `GEMINI_API_KEY` for live replies; demo diff manifest can be **seeded** without Gemini.

### Draft planning — not committed

- **Daily Workspace Usability (Sprint 2 draft):** [`docs/planning/sprint-2-draft.md`](planning/sprint-2-draft.md).

### Future candidates — not scheduled

- **Historical recurring-task hygiene** — past-starting series distortion (outside Sprint 2 draft).

## Links

| Link | Status |
|------|--------|
| [github.com/Trevor5008/Palander](https://github.com/Trevor5008/Palander) | Public source |
| Portfolio case-study page | **Not published yet** — adapt from this document |
| Hosted Palander demo | **Does not exist** — local walkthrough only ([`docs/demo/walkthrough.md`](demo/walkthrough.md)) |

Setup: [`README.md`](../README.md). Release history: [`CHANGELOG.md`](../CHANGELOG.md).