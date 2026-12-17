#!/usr/bin/env bash
# Backend pytest (SQLite in-memory). Does not require Docker or Postgres.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/backend"

PYTHON=""
for candidate in python3.12 python3 python; do
  if command -v "$candidate" >/dev/null 2>&1; then
    PYTHON="$candidate"
    break
  fi
done

if [[ -z "$PYTHON" ]]; then
  echo "Python 3.12+ required to run backend tests (install locally; API can still use Docker)." >&2
  exit 1
fi

if [[ ! -x .venv/bin/pytest ]]; then
  echo "Bootstrapping backend test dependencies into backend/.venv (first run only)..." >&2
  "$PYTHON" -m venv .venv
  .venv/bin/pip install -q -r requirements-dev.txt
fi

exec .venv/bin/pytest "$@"