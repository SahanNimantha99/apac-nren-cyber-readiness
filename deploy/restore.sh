#!/usr/bin/env bash
# Disaster recovery into an EMPTY deployment. Never overwrites a live database.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
[[ ${1:-} = --empty-target && -n ${2:-} ]] || { echo 'Usage: bash deploy/restore.sh --empty-target RESTIC_SNAPSHOT_ID'; exit 2; }
set -a; source .backup.env; set +a
: "${RESTIC_REPOSITORY:?}" "${RESTIC_PASSWORD:?}"
compose=(bash deploy/compose.sh)
"${compose[@]}" up -d --wait db
count=$("${compose[@]}" exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema = '\''public'\''"')
[[ "$count" = 0 ]] || { echo 'Target database is not empty. Restore to a fresh server/project, not over live data.'; exit 1; }
mkdir -p backups
stage=$(mktemp -d "$PWD/backups/restore.XXXXXXXX")
restic restore "$2" --target "$stage"
mapfile -t dumps < <(find "$stage" -name database.dump -type f)
[[ ${#dumps[@]} = 1 ]] || { echo 'Expected one database dump in snapshot.'; exit 1; }
snapshot=$(dirname "${dumps[0]}")
(cd "$snapshot" && sha256sum -c SHA256SUMS)
# Do not silently change existing production keys or database credentials.
python3 - "$snapshot/.env.production" .env.production <<'PY'
import sys
from pathlib import Path
def read(path):
 return dict(line.split('=',1) for line in Path(path).read_text().splitlines() if '=' in line and not line.startswith('#'))
a,b=map(read,sys.argv[1:])
for key in ['SESSION_SECRET','ENCRYPTION_KEY','REGISTRY_CHECKER_SECRET']:
 if a.get(key)!=b.get(key):raise SystemExit('Key mismatch: '+key+'. Copy the original value from the restored .env.production, then retry.')
PY
"${compose[@]}" stop app registry-checker caddy
"${compose[@]}" exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --single-transaction --exit-on-error --no-owner --no-acl' < "$snapshot/database.dump"
"${compose[@]}" run --rm --no-deps -T --user root --entrypoint tar app xzf - -C /app/storage < "$snapshot/storage.tar.gz"
"${compose[@]}" run --rm --no-deps -T --user root --entrypoint tar registry-checker xzf - -C /data < "$snapshot/checker.tar.gz"
mkdir -p data/private
tar xzf "$snapshot/private.tar.gz" -C data/private
"${compose[@]}" run --rm --no-deps --user root --entrypoint sh app -c 'chown -R 10001:10001 /app/storage'
# The checker image owns /data; repair ownership after moving between hosts.
"${compose[@]}" run --rm --no-deps --user root --entrypoint sh registry-checker -c 'chown -R checker:checker /data'
echo "Restored. Private recovery files remain in $stage until you have verified the site."
echo 'Run bash deploy/deploy.sh with the matching release images to apply any pending migrations and start.'
