#!/usr/bin/env bash
# Encrypted off-server snapshot of the DB, private files and original encryption keys.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
[[ -f .backup.env ]] || { echo 'Configure .backup.env first.'; exit 1; }
set -a; source .backup.env; set +a
: "${RESTIC_REPOSITORY:?}" "${RESTIC_PASSWORD:?}"
[[ "$RESTIC_REPOSITORY" = s3:* || "$RESTIC_REPOSITORY" = sftp:* || "$RESTIC_REPOSITORY" = rest:* ]] || { echo 'Off-server repository required.'; exit 1; }
restic snapshots --json >/dev/null
compose=(bash deploy/compose.sh)
mkdir -p backups
# A release holds this same lock across backup, migration and verification.
if ! [[ /proc/$$/fd/9 -ef backups/backup.lock ]]; then exec 9>backups/backup.lock; fi
flock -n 9 || { echo 'A backup is already running.'; exit 1; }
stamp=$(date -u +%Y%m%dT%H%M%SZ)
stage="$PWD/backups/$stamp"
mkdir -m 700 "$stage"
running=$("${compose[@]}" ps --services --status running | grep -E '^(app|registry-checker)$' || true)
resume(){ if [[ -n "$running" ]]; then "${compose[@]}" start $running >/dev/null || true; fi; }
trap resume EXIT
# Brief maintenance window makes DB and evidence files a consistent backup.
"${compose[@]}" stop app registry-checker
"${compose[@]}" exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner --no-acl' > "$stage/database.dump"
"${compose[@]}" run --rm --no-deps --user root --entrypoint tar app czf - -C /app/storage . > "$stage/storage.tar.gz"
"${compose[@]}" run --rm --no-deps --user root --entrypoint tar registry-checker czf - -C /data . > "$stage/checker.tar.gz"
tar czf "$stage/private.tar.gz" -C data/private .
cp .env.production docker-compose.prod.yml Caddyfile "$stage/"
"${compose[@]}" images > "$stage/images.txt"
(cd "$stage" && sha256sum database.dump storage.tar.gz checker.tar.gz private.tar.gz .env.production > SHA256SUMS)
if [[ ${1:-} != --quiesce ]]; then resume; running=''; fi
# Fixed parent path means restic retention can group successive snapshots.
restic backup "$stage" --tag nren --host nren-production
restic check
# Local plaintext copy no longer needed after successful encrypted upload/check.
rm -rf -- "$stage"
running='' # Successful quiesced backup transfers responsibility to the deployer.
echo 'Encrypted off-server backup completed.'
