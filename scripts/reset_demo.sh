#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "Resetting Docker volumes and starting API + Postgres..."
docker compose down -v
docker compose up -d --build --wait

echo "Seeding demo dataset (API container DB)..."
docker compose exec -T api python -m app.demo_seed

echo "Start the UI: cd frontend && npm ci && npm run dev"
ANCHOR="$(python3 -c "import json; print(json.load(open('backend/fixtures/demo/profile.json'))['anchor_date'])")"
echo "Open: http://localhost:5173/?date=${ANCHOR}  (login dev / dev)"