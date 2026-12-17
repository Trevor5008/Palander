# Interim sprint — Planning Co-Pilot shell

**Window:** Dec 12, 2026 – Jan 10, 2027 (Pre-Spring 2027 interim)  
**Status:** UI shell in frontend (mock chat). Backend: **diff API** + **`POST /agent/chat`** (Gemini AI Studio). Frontend still needs to call `/agent/chat` and wire preview/commit.

## What shipped

- `/planning` is a **viewport-height** two-pane workspace:
  - **Live Objectives Board** — existing objective CRUD by domain (from legacy Objectives tab).
  - **Co-Pilot** — local chat transcript + composer (mock replies, no network).
  - **Diff manifest** — collapsible drawer with staged proposals; Apply/Dismiss updates local state only.
- **Mobile (`< md` / 768px):** segmented toggle switches between Objectives and Co-Pilot panes.
- **Removed from route:** Weekly review and Progress summary tabs (components remain in repo for now; APIs unchanged).

## Re-capture demo media

After merge, refresh [`docs/demo/images/planning.png`](../demo/images/planning.png) per [`CAPTURE.md`](../demo/CAPTURE.md).

## Database (Alembic 010)

Revision **010** adds `energy_logs`, event runway buffers, objective `target_hours`, and tasks **`objective_id`** (replacing `task_objectives`). See [`docs/schema.md`](../schema.md).

## Agent diff API

- `POST /agent/preview-diff` — validates a `ScheduleDiffBatch` (objective / event / task `CREATE` | `UPDATE` | `DELETE`); **no DB writes**; returns per-item `before`/`after` snapshots and `errors[]`.
- `POST /agent/commit-diff` — re-validates and applies the batch in one transaction (`client_ref` → id map for intra-batch links).
- Bodies: [`backend/app/schemas/schedule_diff.py`](../../backend/app/schemas/schedule_diff.py).

## Agent chat (Gemini)

- `POST /agent/chat` — assembles bounded planning context (domains, objectives, events, tasks, energy, runway, domain activity), calls **Google Gemini** (`GEMINI_API_KEY`, `AGENT_CHAT_MODEL`), returns `reply` + `proposed_batch` + read-only `preview` (no DB writes).
- Env: see [`.env.example`](../../backend/.env.example). Schedule PDF import still uses optional `SCHEDULE_PARSER_*` (separate).

## Energy and domain neglect (#40)

- API: `POST /energy-logs`, `GET /energy-logs/latest` (tier `low`/`medium`/`high`), `GET /domains/activity` (14-day neglect threshold).
- UI: header energy check-in on Daily/Planning; neglect badges on objectives board and daily domain coverage.

## Follow-on

- Wire Planning Co-Pilot UI to `/agent/chat` and diff manifest to preview/commit endpoints.
- Carry-forward and weekly allocation via co-pilot instead of static tables.