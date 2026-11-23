#!/usr/bin/env bash
# Executed by the news timer in the existing production Compose directory.
set -euo pipefail
umask 077

[[ -f .env.production && -f docker-compose.prod.yml ]] || {
  echo "Production Compose configuration is missing." >&2
  exit 1
}
exec 8>>.deploy.lock
if ! flock -n 8 || [[ -f .deploy-review-required ]]; then
  echo "Release in progress or awaiting review; pickup deferred."
  exit 0
fi

# Read lock status without acquiring the backup lock. The backup script uses a
# non-blocking flock and must always be able to acquire its lock ahead of news.
locked_files=$(lslocks --raw --noheadings --notruncate --output PATH)
if grep -Fxq -- "$PWD/backups/backup.lock" <<< "$locked_files"; then
  echo "Backup in progress; pickup deferred."
  exit 0
fi

compose=(bash deploy/compose.sh)
app_id=$("${compose[@]}" ps --status running -q app)
if [[ -z $app_id ]]; then
  echo "Website offline; pickup deferred."
  exit 0
fi

# Bound the actual container process, not only the systemd Docker client.
# Use the installed ops image and leave other services under deployment control.
"${compose[@]}" -f - run --rm --no-deps --pull never -T \
  -e NODE_OPTIONS=--max-old-space-size=96 -e MALLOC_ARENA_MAX=2 \
  ops timeout -k 10 300 node --import tsx scripts/collect-news.ts <<'LIMITS'
services:
  ops:
    mem_limit: 192m
    memswap_limit: 320m
    cpus: 0.5
LIMITS
