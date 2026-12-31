# Data flow

How events, tasks, and objectives move between the React UI, FastAPI API, and PostgreSQL (v0.13.0+). Browser auth uses an HttpOnly session cookie (`POST /auth/login`); scripts/tests may use Bearer JWT.

## Authentication and tenancy

Browsers authenticate with an **HttpOnly** session cookie set by `POST /auth/login` or `POST /auth/register`. Pytest and automation use `Authorization: Bearer <jwt>` (or Hermes `X-API-Key` when configured). Every resource router resolves `user_id` from the session and filters reads/writes to that tenant.

### Registration (#69)

`GET /auth/registration` (no auth) returns `{ "mode": "disabled" | "open" | "invite" }` for the login page—never exposes the invite secret.

`POST /auth/register` body: `username`, `email`, `password` (min 8 chars), optional `invite_token`.

| `ALLOW_SIGNUP` | `SIGNUP_INVITE_TOKEN` | `mode` | `POST /auth/register` |
|----------------|----------------------|--------|------------------------|
| `true` | any | `open` | Allowed |
| `false` | set | `invite` | Allowed only if `invite_token` matches |
| `false` | unset | `disabled` | **403** |

On success: insert `users` row, call domain provisioning (`career`, `health`, `finances`, `school`, `life` with `exclude_from_neglect` on `life`), issue JWT cookie (same shape as login). Conflicts on username/email → **409**.

Env: [`backend/.env.example`](../backend/.env.example) (`ALLOW_SIGNUP`, `SIGNUP_INVITE_TOKEN`). Docker Compose loads `backend/.env` on the `api` service.

### Login UI

[`LoginView`](../frontend/src/pages/LoginView.tsx): sign-in always; **Create account** tab when `mode` is `open` or `invite` (invite field when `invite`). Dev hint `dev` / `dev` only in Vite dev builds.

## Schema

Entity-relationship reference: [`schema.md`](schema.md).

## Architecture flow

```mermaid
flowchart TB
  subgraph frontend ["Frontend: React / Vite"]
    DailyView[DailyView]
    PlanningView[PlanningView]
    CalendarView[CalendarView]
    EventModal[EventModal]
    mappers[apiMappers.ts]
    apiTs[api.ts]
  end

  subgraph backend ["Backend: FastAPI"]
    domainsRouter["GET /domains"]
    objectivesRouter["/objectives CRUD"]
    eventsRouter["/events CRUD"]
    tasksRouter["/tasks CRUD"]
    dailyWorkspaceRouter["GET /daily-workspace"]
    pydantic[Pydantic schemas]
    sqlalchemy[SQLAlchemy models]
  end

  DB[(PostgreSQL)]

  DailyView --> apiTs
  PlanningView --> apiTs
  CalendarView --> apiTs
  EventModal --> mappers
  EventModal --> apiTs
  mappers --> apiTs

  apiTs --> domainsRouter
  apiTs --> objectivesRouter
  apiTs --> eventsRouter
  apiTs --> tasksRouter
  apiTs --> dailyWorkspaceRouter

  domainsRouter --> pydantic
  objectivesRouter --> pydantic
  eventsRouter --> pydantic
  tasksRouter --> pydantic
  dailyWorkspaceRouter --> pydantic
  pydantic --> sqlalchemy
  sqlalchemy --> DB
```

| Layer | Key files |
|-------|-----------|
| Views | `frontend/src/pages/DailyView.tsx`, `PlanningView.tsx`, `CalendarView.tsx` |
| Modal | `frontend/src/modals/EventModal.tsx` |
| Client | `frontend/src/api.ts`, `frontend/src/utils/apiMappers.ts` |
| API | `backend/app/routers/domains.py`, `objectives.py`, `events.py`, `tasks.py`, `daily_workspace.py` |
| Validation | `backend/app/schemas/*.py`, `backend/app/services/link_validation.py` |
| Persistence | `backend/app/models/*.py` |

## CRUD sequence

Typical path when a user opens a view, creates or edits an entry, and sees it reflected in the UI.

```mermaid
sequenceDiagram
  participant View as CalendarOrDailyView
  participant Modal as EventModal
  participant Mappers as apiMappers
  participant API as apiClient
  participant BE as FastAPI
  participant DB as PostgreSQL

  Note over View,DB: Page load lists for date range
  View->>API: GET events and tasks in range
  API->>BE: list_events and list_tasks
  BE->>DB: SELECT by user and dates
  BE-->>API: EventRead and TaskRead rows
  API-->>View: JSON arrays
  View->>View: Render timeline or markers

  Note over View,DB: Daily execution pane
  View->>API: GET daily-workspace
  API->>BE: assemble sections
  BE->>DB: planned overdue completed queries
  BE-->>API: workspace payload
  API-->>View: Today Overdue Completed

  Note over View,DB: Open modal create or edit
  View->>Modal: open with date or existing item
  Modal->>API: GET domains and objectives
  Modal->>API: GET events for link dropdown

  Note over View,DB: Save
  Modal->>Mappers: form to Create or Update DTO
  Mappers-->>Modal: JSON with domain and objective links
  alt Create
    Modal->>API: POST events or tasks
    API->>BE: validate links then insert
    BE->>DB: INSERT
    Note over BE,DB: POST /events and agent event CREATE may auto-complete exactly one matching active task instance for that day (recurring uses task_occurrences)
  else Edit
    Modal->>API: PATCH events or tasks
    API->>BE: validate then update
    BE->>DB: UPDATE
  end
  BE-->>API: saved row
  API-->>Modal: success
  Modal->>View: onSaved callback
  View->>API: refetch lists and workspace
```

## Field mapping (modal → API)

| Modal field | Event API | Task API |
|-------------|-----------|----------|
| `title` | `title` | `name` |
| date + times | `start_at`, `end_at` | `planned_for`, `due_at` |
| `domain` (slug) | `domain_id` | `domain_id` (required) |
| objectives | `objective_ids` (multi) | `objective_id` (optional, single) |
| `linkedEventId` | — | `event_id` |
| bundled checklist (event edit) | — | multiple `task` rows with same `event_id` |

**Bundled time blocks:** One timed `event` is the container; several `task` rows with `event_id` set are checklist activities inside that block (untimed `due_at` on the block’s day). They appear in `GET /daily-workspace` `bundled_blocks`, not in flat `today`/`overdue`. Pal may stage one `event` CREATE plus several `task` CREATE ops with `event_id` set to the event’s `client_ref` when the user describes multiple activities in the **same** interval; separate intervals still get one event per block.

## Daily execution (0.11+)

```mermaid
sequenceDiagram
  participant DailyView
  participant API as GET /daily-workspace
  participant DB as PostgreSQL

  DailyView->>API: date from URL
  API->>DB: active tasks planned_for = date
  API->>DB: active tasks due_at before date start
  API->>DB: completed tasks on date
  API->>DB: event minutes + counts by domain/objective
  API-->>DailyView: structured sections
  DailyView->>API: PATCH /tasks/{id} complete / reschedule
```

**UI (0.13+):** `DailyExecutionPane` includes a **Time blocks** section for `bundled_blocks` (nested checklist tasks) plus flat **Today** / **Overdue**. Event-linked tasks are hidden from timeline lanes; the parent event shows an activity count.

**UI (0.13):** `DailyExecutionPane` renders API sections in block order inside a bounded scroll area. **Completed today** is collapsed until expanded. **Overdue** shows the first 10 rows, then **Show more** (client-side pagination; full list still comes from `GET /daily-workspace`). Recurring task rows may include `occurrence_date` and scope parameters on PATCH.

| Route | View |
|-------|------|
| `/` | Daily (timeline + execution pane) |
| `/planning` | Objectives, weekly review, progress tabs |
| `/daily` | Redirect to `/` |
| `/weekly` | Week timeline |
| `/monthly` | Month grid + schedule import |

## Day and week timelines (UI)

Timed **events** and **tasks** on [`DayTimeline`](../frontend/src/components/DayTimeline.tsx) and [`WeekTimeline`](../frontend/src/components/WeekTimeline.tsx) share one vertical hour grid. Positioning is client-side only (no extra API fields).

| Concern | Implementation |
|---------|----------------|
| Hour row height | [`frontend/src/constants/time.ts`](../frontend/src/constants/time.ts) — `VISIBLE_HOUR_COUNT` (12 visible hours in the scroll viewport), static Tailwind `HOUR_ROW_HEIGHT_CLASS`, `TIMELINE_VIEWPORT_HEIGHT` |
| Block `top` / `height` | [`frontend/src/utils/timeline.ts`](../frontend/src/utils/timeline.ts) — `getEventBlockStyle`, `measureRowHeight` from `[data-hour]` rows |
| Overlapping intervals | [`frontend/src/utils/eventLaneLayout.ts`](../frontend/src/utils/eventLaneLayout.ts) — greedy columns + overlap clusters; `laneHorizontalStyle` for day vs week column width |
| Min block size / lane math | `TIMED_BLOCK_ROW_FRACTION` (0.4 of one hour row) and `TIMED_BLOCK_MIN_DURATION_MS` (24 minutes) so lane collision matches painted height |
| All-day band | Untimed tasks (`due_at` local `00:00` or `23:59`) and all-day events use the band above the grid, not lanes |

Concurrent events at the same time (e.g. two 4:00 PM classes) render in **side-by-side lanes** so each block remains clickable to open the edit modal. This is separate from **`collision_warnings`** on agent diff preview (warn-only backend check when *staging* new times).

**Tests:** [`frontend/src/utils/eventLaneLayout.test.ts`](../frontend/src/utils/eventLaneLayout.test.ts), [`frontend/src/components/DayTimeline.test.tsx`](../frontend/src/components/DayTimeline.test.tsx).

## Energy check-in and domain telemetry

- **`POST /energy-logs`** — body `{ tier: "low"|"medium"|"high", tags?: string[] }`; appends a row to `energy_logs`.
- **`GET /energy-logs/latest`** — latest tier for the authenticated user (404 if none).
- **`GET /domains/activity`** — per-domain `days_since_last_completed_activity` (from completed tasks and past events), trailing 7-day `recent_load`, and `neglected` when inactive ≥ 14 days.

The Daily / Planning header uses the energy endpoints for a compact check-in control; objectives board and daily domain coverage show neglect badges from `/domains/activity`. Agent chat context reuses the same domain telemetry service.

## Agent chat + schedule diff (interim)

Natural-language planning uses **`POST /agent/chat`**: deterministic context assembly → **Gemini** (AI Studio) → `ScheduleDiffBatch` → **`preview_schedule_diff`** (read-only). Clients apply via **`POST /agent/commit-diff`**. **Daily** Pal sends optional **`focus_date`** (`YYYY-MM-DD`); **`GET /agent/context`** accepts the same query. Context spans `focus_date - AGENT_CONTEXT_LOOKBACK_DAYS` through `focus_date + AGENT_CONTEXT_HORIZON_DAYS - 1`, with `calendar_today` vs `focus_date` in the snapshot. **Planning** omits `focus_date` (calendar today). Hermes uses MCP list-events/tasks for extra ranges. When the user logs a **completed** past time block, Pal may stage both the event and a matching open today/overdue task completion in one batch (future scheduling stays event-only); for recurring tasks, task UPDATE must use **`scope=occurrence`** and **`occurrence_date`** (commit also infers this when the model omits it). **`POST /events`** and event CREATE in a commit batch auto-complete a single clearly matching instance (same domain and normalized title on the event day). Ambiguous matches are left unchanged. User confirms Pal batches via the diff manifest. Bundled prompts that mention several activities should yield **multiple** staged operations (one per distinct block), not a single merged event.

```mermaid
sequenceDiagram
  participant UI as Planning_Pal
  participant Ingest as POST_agent_documents
  participant Chat as POST_agent_chat
  participant Ctx as agent_context
  participant Retr as hybrid_retrieval
  participant Gemini as Gemini_API
  participant Prev as preview_schedule_diff
  participant DB as PostgreSQL

  UI->>Ingest: syllabus PDF or text
  Ingest->>DB: chunk and embed
  UI->>Chat: message plus history document_ids optional focus_date
  Chat->>Ctx: assemble snapshot for focus_date window
  Ctx->>DB: SELECT only
  Chat->>Retr: embed message and search chunks
  Retr->>DB: SQL scope plus vector rank
  Retr-->>Chat: retrieved_chunks
  Chat->>Gemini: context plus user message
  Gemini-->>Chat: reply and ScheduleDiffBatch
  Chat->>Prev: preview batch
  Prev->>DB: validate and collision check
  Chat->>DB: INSERT staged_diff_batch
  Chat-->>UI: reply preview staged_batch_id
```

Direct tooling (no LLM) can still call diff endpoints. Pal and syllabus tooling can also send a **`ScheduleDiffBatch`** directly—no silent writes.

**Hermes / service auth (#35):** Browsers use HttpOnly session cookies; tests and Hermes may use `Authorization: Bearer` or **`X-API-Key`** when `PALANDER_SERVICE_TOKEN` is set (maps to `PALANDER_SERVICE_USER_ID`). Read-only context: **`GET /agent/context`** (optional `focus_date`; `free_runway_windows`, horizon tasks/events, `domain_activity`; 72h radar = filter tasks by `due_at` or `GET /tasks` with a 72h window).

**Staged batches:** `POST /agent/batches` runs `preview_schedule_diff` and stores the batch (no event/task/objective writes). Planning/Daily diff manifest loads **`GET /agent/batches?status=staged`** (newest first) and polls for Hermes-staged rows; apply still uses **`POST /agent/commit-diff`** in the UI only. MCP wrapper: [`mcp/palander/README.md`](../mcp/palander/README.md) (no commit tool).

**Syllabus retrieval (#30):** Chunks use pgvector on Postgres (JSON embeddings in SQLite tests). `preview_schedule_diff` adds **collision_warnings** when proposed event times overlap existing timed events (warn-only).

**Daily UI (`/`):** Schedule column plus a right workspace: on **desktop (`lg+`)**, **Daily execution** and **Pal** are separate tabs (one full-height pane at a time; Pal chat + diff manifest). On **phone**, top tabs remain **Schedule | Tasks | Pal**. Staged batches show a count on the Pal tab and an **Open Pal** shortcut on the execution pane. See [Day and week timelines (UI)](#day-and-week-timelines-ui) for the hourly grid and overlap lanes.

**Planning UI (`/planning`):** Pal calls **`POST /agent/chat`** (conversation + staged batch), **`POST /agent/preview-diff`** (re-validate), and **`POST /agent/commit-diff`** (apply). The diff manifest shows per-operation field summaries from the preview payload; the Live Objectives board reloads after a successful commit.

```mermaid
sequenceDiagram
  participant UI as Planning_Pal
  participant API as FastAPI
  participant Svc as schedule_diff_service
  participant DB as PostgreSQL

  UI->>API: POST /agent/preview-diff (JWT)
  API->>Svc: validate + snapshot
  Svc->>DB: SELECT only (before rows)
  Svc-->>UI: preview valid flag and per-item before or after

  UI->>API: POST /agent/commit-diff (same batch)
  API->>Svc: validate + apply in one transaction
  Svc->>DB: INSERT/UPDATE/DELETE ordered objective then event then task
  alt any error
    Svc->>DB: ROLLBACK
  end
  Svc-->>UI: client_ref_map or errors
```

| Field | Meaning |
|-------|---------|
| `client_ref` | On CREATE; stable key for later `objective_id` / `event_id` string refs in the same batch |
| `objective_ids` / `objective_id` | Events: list of ids or refs; tasks: single optional ref |
| `scope` / `occurrence_*` | Task/event UPDATE/DELETE recurrence parity with existing PATCH APIs |

## Planning review (0.12+)

- `GET /planning/weekly-review?week_start=` — domain allocation, objective warnings, carry-forward tasks
- `GET /planning/progress?weeks=` — completed objectives and weekly task activity
- `POST /planning/carry-forward` — bulk `planned_for` updates

## Legacy notes

Removed in 0.12 (migration 008). Upgrading from 0.11: see [`legacy-notes-export.md`](legacy-notes-export.md).

## Recurrence (0.6+ / 0.12 events / 0.13 tasks)

- Events: RRULE expansion on `GET /events`; PATCH/DELETE accept `scope=occurrence|future|series` and `occurrence_start_at` for instance edits
- Tasks: recurring series expand on `GET /tasks` and daily workspace; per-date state in `task_occurrences`; PATCH/DELETE use `occurrence_date` + `scope`; series fields include `timezone`, `recurrence_until`, `estimated_duration_minutes`, `overdue_policy` (`keep_overdue`, `skip_expired`, `carry_forward`)
- Event modal: multi-select objectives on events; single optional objective on tasks; task recurrence mirrors event scope UX (**Starting on** for series, **Planned for** when editing one occurrence)
- Links: events use `objective_ids[]` (all must belong to the event domain); tasks use optional `objective_id` (must belong to the task domain)

## Schedule import (0.6+ / PDF 0.8+)

Unchanged — see prior release notes in [`CHANGELOG.md`](../CHANGELOG.md).

## Not wired yet

- PDF OCR for scanned schedules
- Task/event reminders in the UI
- Obsidian sync and knowledge-graph features (out of product scope)
