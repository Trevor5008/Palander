# Demo capture metadata

| Field | Value |
|-------|--------|
| Palander version | 0.13.0 (interim sprint — see [Unreleased `CHANGELOG.md`](../../CHANGELOG.md)) |
| Anchor date | 2026-12-16 (from [`backend/fixtures/demo/profile.json`](../../backend/fixtures/demo/profile.json)) |
| Desktop viewport | 1440×900 |
| Mobile device | iPhone 13 (Playwright preset) |
| Browser | Chromium (Playwright headless) |
| OS | Linux |
| API | Docker Compose (`localhost:8000`) |
| UI | Vite dev server (`localhost:5173`) |
| Login | `dev` / `dev` (local seed only) |
| Theme | Default **dark**; record GIF with dark-first UI |

**No public hosted demo** — screenshots and GIF reflect a local developer environment only.

Assets live in [`images/`](images/):

| File | Scene |
|------|--------|
| `hero.png` | Daily — timeline + execution pane |
| `daily.png` | Daily — same viewport (alias for docs) |
| `planning.png` | Planning — live objectives board + Pal column |
| `pal-planning.png` | Planning — Pal composer |
| `diff-manifest.png` | Planning — diff manifest with seeded staged batch |
| `recurrence.png` | Task/event modal — recurrence |
| `schedule-import.png` | Monthly schedule import (paste text) |
| `mobile-daily.png` | Daily — phone tabs (Schedule / Tasks / Pal) |
| `mobile-month.png` | Monthly — dot grid + day list |
| `walkthrough.gif` | hero → planning → Pal → diff manifest → recurrence → import → mobile month (each frame letterboxed to 1280×720 so portrait mobile is not stretched) |

**Capture commit:** document `git rev-parse HEAD` on the branch you merge after re-capture (images captured against seeded DB at anchor `2026-12-16`).

Re-capture steps: `./scripts/reset_demo.sh`, `npm run dev` at `http://localhost:5173` (use **localhost**, not `127.0.0.1`, so API CORS matches), then `cd frontend && npm run capture:demo`. Staged diff manifest data comes from demo seed — **no `GEMINI_API_KEY` required** for manifest screenshots.