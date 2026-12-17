# Interim sprint — Planning Co-Pilot shell

**Window:** Dec 12, 2026 – Jan 10, 2027 (Pre-Spring 2027 interim)  
**Status:** UI shell merged in frontend; agent API not implemented.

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

## Follow-on

- `POST /agent/chat` (or SSE) and tool calls into existing objective/task/event APIs.
- Diff manifest drives real preview/apply transactions.
- Carry-forward and weekly allocation via co-pilot instead of static tables.