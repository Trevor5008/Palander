# Interim sprint — Planning Co-Pilot shell

**Window:** Dec 12, 2026 – Jan 10, 2027 (Pre-Spring 2027 interim)  
**Status:** UI shell in frontend; **structured diff API** (`POST /agent/preview-diff`, `POST /agent/commit-diff`) on backend. Chat/LLM not wired yet.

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

## Follow-on

- `POST /agent/chat` (or SSE) producing `ScheduleDiffBatch` JSON from natural language / syllabus text.
- Wire Planning Co-Pilot diff manifest to preview/commit endpoints (replace local mock state).
- Carry-forward and weekly allocation via co-pilot instead of static tables.