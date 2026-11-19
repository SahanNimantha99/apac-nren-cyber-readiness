#!/usr/bin/env bash
# ONLY an empty installation. Existing installations must restore/import their DB instead.
set -euo pipefail
cd "$(dirname "$0")/.."
compose=(bash deploy/compose.sh)
count=$("${compose[@]}" exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc '\''SELECT count(*) FROM "User"'\''')
[[ "$count" = 0 ]] || { echo 'Users already exist; refusing to seed production.'; exit 1; }
read -r -p 'Initial admin email: ' SEED_ADMIN_EMAIL
read -r -s -p 'Initial admin password (16+ characters): ' SEED_ADMIN_PASSWORD; echo
[[ ${#SEED_ADMIN_PASSWORD} -ge 16 && "$SEED_ADMIN_EMAIL" = *@* ]] || exit 1
export SEED_ADMIN_EMAIL SEED_ADMIN_PASSWORD
"${compose[@]}" run --rm --no-deps -e SEED_ADMIN_EMAIL -e SEED_ADMIN_PASSWORD -e SEED_DEMO_USERS=0 ops npx prisma db seed
unset SEED_ADMIN_PASSWORD
