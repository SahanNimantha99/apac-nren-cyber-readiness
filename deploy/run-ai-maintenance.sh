#!/usr/bin/env bash
# Run on the existing Lightsail host; the installed helper uses the current ops image.
set -euo pipefail
umask 077
mode=maintain
if [[ $# == 1 && $1 == --index ]]; then
  mode=index
elif [[ $# != 0 ]]; then
  echo "Usage: $0 [--index]" >&2
  exit 64
fi

[[ -f .env.production && -f docker-compose.prod.yml && -f deploy/compose.sh && -d backups ]] || {
  echo "Run from the existing production Compose directory." >&2
  exit 1
}

defer() {
  echo "AI $mode deferred: $1."
  # An explicit first-release indexing request must not report success if skipped.
  if [[ $mode == index ]]; then exit 75; fi
  exit 0
}

# Same lock order as deploy/deploy.sh. Holding both prevents races with a release,
# the backup and the news collector. Never truncate an existing lock file.
exec 8>>.deploy.lock
flock -n 8 || defer "release or another maintenance job is running"
[[ ! -e .deploy-review-required ]] || defer "deployment awaits review"
exec 9>>backups/backup.lock
flock -n 9 || defer "backup is running"

compose=(bash deploy/compose.sh)
app_id=$("${compose[@]}" ps --status running -q app)
db_id=$("${compose[@]}" ps --status running -q db)
[[ -n $app_id && -n $db_id ]] || defer "website or database is offline"
# Bound the container itself, rather than only the Docker client. Use only the
# locally installed release image and do not bring up dependencies or change services.
"${compose[@]}" -f - run --rm --no-deps --pull never -T \
  -e NODE_OPTIONS=--max-old-space-size=96 -e MALLOC_ARENA_MAX=2 \
  ops timeout -k 10 300 node --import tsx "scripts/assistant/$mode.ts" <<'LIMITS'
services:
  ops:
    mem_limit: 192m
    memswap_limit: 320m
    cpus: 0.5
LIMITS
echo "AI $mode completed."
