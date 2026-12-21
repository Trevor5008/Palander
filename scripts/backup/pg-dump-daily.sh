#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETAIN="${BACKUP_RETAIN_COUNT:-14}"
INTERVAL_SEC="${BACKUP_INTERVAL_SEC:-86400}"

mkdir -p "$BACKUP_DIR"

run_backup() {
  local stamp file
  stamp="$(date -u +%Y%m%d-%H%M%S)"
  file="${BACKUP_DIR}/palander-${stamp}.sql.gz"
  echo "Backing up to ${file}..."
  pg_dump -h "${PGHOST}" -U "${PGUSER}" -d "${PGDATABASE}" | gzip > "$file"
  echo "Backup complete."
  # Prune oldest beyond RETAIN
  mapfile -t files < <(ls -1t "${BACKUP_DIR}"/palander-*.sql.gz 2>/dev/null || true)
  if ((${#files[@]} > RETAIN)); then
    for old in "${files[@]:RETAIN}"; do
      rm -f "$old"
      echo "Pruned ${old}"
    done
  fi
}

run_backup
while true; do
  sleep "$INTERVAL_SEC"
  run_backup
done