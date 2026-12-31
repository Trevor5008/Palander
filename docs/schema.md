# Database schema (PostgreSQL)

Canonical entity-relationship reference for Palander **interim sprint** (through Alembic revision **014**). Source of truth: SQLAlchemy models in [`backend/app/models/`](../backend/app/models/) and migrations in [`backend/alembic/versions/`](../backend/alembic/versions/).

## Multi-tenancy

Each row in `users` owns an isolated set of `domains`, `objectives`, `events`, `tasks`, `energy_logs`, `planning_documents`, and `staged_diff_batches` via `user_id` foreign keys. The API never returns another user’s primary keys on authenticated routes (cross-tenant access returns **404**).

New users created through `POST /auth/register` get canonical domains provisioned in application code (see [`user_provisioning.py`](../backend/app/services/user_provisioning.py)); the Alembic **002** seed still creates the shared local `dev` user for development.

## Entity-relationship diagram

```mermaid
erDiagram
  users ||--o{ domains : owns
  users ||--o{ objectives : owns
  users ||--o{ energy_logs : logs
  users ||--o{ events : owns
  users ||--o{ tasks : owns

  domains ||--o{ objectives : contains
  domains ||--o{ events : tags
  domains ||--o{ tasks : requires

  objectives ||--o{ tasks : optional
  objectives }o--o{ events : links

  events ||--o{ tasks : optional
  events ||--o{ reminders : has
  events ||--o{ event_occurrence_exceptions : has

  tasks ||--o{ reminders : has
  tasks ||--o{ task_occurrences : has

  users {
    int id PK
    string username UK
    string email UK
    string password_hash
  }

  domains {
    int id PK
    string name
    bool exclude_from_neglect
    int user_id FK
  }

  objectives {
    int id PK
    string title
    date target_date
    numeric target_hours
    string status
    datetime completed_at
    datetime created_at
    datetime updated_at
    int domain_id FK
    int user_id FK
  }

  energy_logs {
    int id PK
    int user_id FK
    string tier
    jsonb tags
    timestamptz logged_at
  }

  events {
    int id PK
    string title
    datetime start_at
    datetime end_at
    bool is_recurring
    string rrule
    string timezone
    datetime recurrence_until
    int buffer_before_mins
    int buffer_after_mins
    string block_kind
    int domain_id FK
    int user_id FK
  }

  tasks {
    int id PK
    string name
    date planned_for
    datetime due_at
    string status
    datetime completed_at
    bool is_recurring
    string rrule
    string timezone
    datetime recurrence_until
    int estimated_duration_minutes
    string overdue_policy
    string energy_level
    int domain_id FK
    int user_id FK
    int event_id FK
    int objective_id FK
  }

  task_occurrences {
    int id PK
    int task_id FK
    date occurrence_date
    string status
    date planned_for
    datetime due_at
    datetime completed_at
    datetime skipped_at
  }

  event_occurrence_exceptions {
    int id PK
    int event_id FK
    datetime occurrence_start_at
    bool cancelled
    string title
    datetime start_at
    datetime end_at
  }

  event_objectives {
    int event_id FK
    int objective_id FK
  }

  reminders {
    int id PK
    string text
    int task_id FK
    int event_id FK
  }
```

## Domain slugs and neglect

Per-user `domains.name` uses canonical slugs: `career`, `health`, `finances`, `school`, `life`. Revision **014** renames legacy `fitness` rows to `health` (same `id`, FKs unchanged) and inserts `life` for each user with `exclude_from_neglect = true`.

`exclude_from_neglect` on `domains`: when true (only `life` today), neglect telemetry always reports `neglected: false` for that domain; daily objective-completion rollups skip objectives in that domain. Scheduled minutes and load still include the domain.

## Bundled activities (`tasks.event_id`)

Optional `tasks.event_id` FK groups checklist-style sub-activities inside one timed `event`. Many tasks may reference the same event. Sub-activities do not get their own timeline lane; runway and domain planned-task rollups treat the container event as the time holder.

`GET /events/{id}` returns `linked_tasks`. `GET /daily-workspace` returns `bundled_blocks` for timed events on that day with linked tasks.

## Event block kinds

`events.block_kind` is optional. `NULL` means a normal timed block. The only app-defined value today is `sleep`. Sleep blocks remain busy intervals for runway scheduling but are excluded from per-domain scheduled-minute budgets and from “last activity” for neglect.

## Constraints (not shown in ER diagram)

| Table | Constraint | Rule |
|-------|------------|------|
| `reminders` | `check_reminder_owner` | Exactly one of `task_id` or `event_id` is set |
| `task_occurrences` | `uq_task_occurrence_date` | One row per `(task_id, occurrence_date)` |
| `event_occurrence_exceptions` | `uq_event_occurrence_exception` | One row per `(event_id, occurrence_start_at)` |
| `objectives` | `objectives_status_check` | `status IN ('active','paused','completed','cancelled')` |
| `tasks` | `tasks_energy_level_check` | `energy_level IS NULL OR energy_level IN ('low','medium','high')` |
| `tasks` | `tasks_estimated_duration_minutes_positive` | `estimated_duration_minutes IS NULL OR estimated_duration_minutes > 0` |
| `events` | buffer checks | `buffer_before_mins >= 0`, `buffer_after_mins >= 0` |
| `energy_logs` | tier check | `tier IN ('low','medium','high')` |

Index: `ix_energy_logs_user_logged_at` on `energy_logs (user_id, logged_at DESC)`.

## Objective and task status values

| Entity | `status` values |
|--------|-----------------|
| `objectives` | `active`, `paused`, `completed`, `cancelled` |
| `tasks` | `active`, `completed`, `cancelled` |
| `task_occurrences` | `active`, `completed`, `cancelled`, `skipped` |

## Recurrence

Events and tasks store RRULE (`DAILY` / `WEEKLY` / `MONTHLY`, optional `INTERVAL`, required `UNTIL`). Events expand virtually; recurring tasks merge RRULE dates with `task_occurrences` for per-date complete/move/skip.

## API note (revision 010)

Tasks expose a single `objective_id` (optional FK). Events still use many-to-many `objective_ids` via `event_objectives`. The legacy `task_objectives` join table was removed after backfill into `tasks.objective_id`.

## Maintenance

Update this file in the same change set as any Alembic revision that changes columns or relationships.