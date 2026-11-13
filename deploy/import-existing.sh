#!/usr/bin/env bash
# Move a Windows/local database without resetting it. Accept only pg_dump custom format.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -f ${1:-} ]] || { echo 'Usage: bash deploy/import-existing.sh data/private/database.dump'; exit 2; }
compose=(bash deploy/compose.sh)
"${compose[@]}" up -d --wait db
count=$("${compose[@]}" exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema = '\''public'\''"')
[[ "$count" = 0 ]] || { echo 'Database is not empty. Refusing to replace it.'; exit 1; }
"${compose[@]}" exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --single-transaction --exit-on-error --no-owner --no-acl' < "$1"
echo 'Existing database imported. No seed/reset was performed.'
