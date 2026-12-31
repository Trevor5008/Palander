# Demo walkthrough (PAL-S1-003)

Synthetic data only — no personal schedules or school-account content. **Anchor date:** `2026-12-16`.

There is **no public hosted demo**; run Palander locally ([`docs/clean-checkout.md`](../clean-checkout.md)). The UI defaults to **dark**; use the header theme control for light or system before capture.

## 1. Reset and seed

```bash
./scripts/reset_demo.sh
```

Or manually:

```bash
docker compose down -v && docker compose up -d --build --wait
docker compose exec -T api python -m app.demo_seed
```

## 2. Frontend

```bash
cd frontend && npm ci && cp -n .env.example .env && npm run dev
```

Log in: **dev** / **dev**

Open: [http://localhost:5173/?date=2026-12-16](http://localhost:5173/?date=2026-12-16)

Refresh README screenshots and GIF after UI changes:

```bash
cd frontend && npm run capture:demo
```

## 3. Daily execution

- Timeline: **Sleep** (prior night, health domain), **Deep work block** (bundled activities), recurring **Team sync** (Tuesdays). Overlapping timed items use side-by-side **lanes**.
- **Time blocks** section: checklist tasks linked to **Deep work block** (“Outline case study sections”, “Capture demo screenshots”).
- Execution pane: **Today** (“Ship demo walkthrough”), **Overdue** (practice drills occurrences), **Completed today** (“Morning review”).
- Header **energy** check-in and domain coverage; task list reflects **72h radar** styling when due soon (see [`docs/data-flow.md`](../data-flow.md)).

## 4. Planning

Navigate to **Planning** (`/planning`).

- **Live Objectives Board** — “Portfolio case study”, “Semester rhythm”; neglect badges when domains lack recent activity.
- **Pal** — chat composer (optional `GEMINI_API_KEY` for live replies); syllabus attach PDF or paste.
- **Diff manifest** — seeded demo includes one **staged batch** (“Polish README screenshots”). Use **Preview** then **Apply** or **Dismiss** (no DB writes until you apply).

## 5. Recurrence

On Daily, open **Practice drills** (overdue recurring task) or **Team sync** on the timeline.

- Event/Task modal shows recurrence fields.
- Edit an occurrence vs series (scope controls) as in MVP 0.13+.

## 6. Schedule import

Open **Monthly** view → schedule import (paste flow).

Paste the contents of [`backend/fixtures/demo/schedule_import.txt`](../../backend/fixtures/demo/schedule_import.txt):

```text
Chemistry Lab,Mon;Wed,09:00,10:30
Team Sync,Tue,13:00,14:00
```

Preview and import generic labels (**Chemistry Lab**, **Team Sync**) — not FIU/PDF fixtures.

## 7. Mobile (PWA)

Install from the browser (manifest + service worker) or narrow the viewport below the `md` breakpoint.

- **Daily** — Schedule / Tasks / Pal tabs; Pal composer uses phone-safe layout.
- **Monthly** — dot grid + day list (`MobileMonthView`) instead of the full desktop grid.

## Fixture reference

| File | Purpose |
|------|---------|
| [`backend/fixtures/demo/profile.json`](../../backend/fixtures/demo/profile.json) | Anchor date + login metadata |
| [`backend/fixtures/demo/staged_batch.json`](../../backend/fixtures/demo/staged_batch.json) | Demo diff manifest batch (resolved at seed time) |
| [`backend/fixtures/demo/schedule_import.txt`](../../backend/fixtures/demo/schedule_import.txt) | Paste for import step |

Capture metadata: [`CAPTURE.md`](CAPTURE.md)