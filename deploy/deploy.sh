#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
exec 8>.deploy.lock
flock -w 600 8 || { echo 'Deployment lock timed out.' >&2; exit 1; }
[[ -f .env.production ]] || { echo 'Production configuration is missing.' >&2; exit 1; }
chmod 600 .env.production
mkdir -p data/private backups
exec 9>backups/backup.lock
flock -w 900 9 || { echo 'Backup lock timed out.' >&2; exit 1; }
compose=(bash deploy/compose.sh)
files=(docker-compose.prod.yml Caddyfile deploy/compose.sh deploy/backup.sh deploy/deploy.sh deploy/verify.sh deploy/release_config.py)
release=false
activated=false
migrating=false
running=''
container=''
previous=''
finish() {
  result=$?
  trap - EXIT
  set +e
  if [[ -n $container ]]; then docker rm "$container" >/dev/null; fi
  if (( result != 0 )); then
    if $migrating; then
      if $release; then printf '%s\n' "$sha $previous" > .deploy-review-required; fi
      echo "Migration or startup failed. Inspect the database and container health before recovery. Previous configuration: ${previous:-existing installation}" >&2
    else
      if $activated; then
        for file in "${files[@]}" .env.production; do cp -p -- "$previous/$file" "$file" || exit 1; done
        rm -f .deploy-review-required
      fi
      if [[ -n $running ]]; then "${compose[@]}" start $running; fi
    fi
  fi
  exit "$result"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
"${compose[@]}" config --quiet
if [[ ${1:-} == --release ]]; then
  [[ $# == 5 && $2 =~ ^[a-f0-9]{40}$ ]] || exit 64
  [[ ! -e .deploy-review-required ]] || { echo "Resolve the previous migration or health failure first." >&2; exit 1; }
  release=true
  sha=$2
  shift 2
  repository=ghcr.io/sahannimantha99/apac-nren-cyber-readiness
  images=()
  for service in app ops checker; do
    [[ $1 =~ ^sha256:[a-f0-9]{64}$ ]] || exit 64
    images+=("$repository-$service@$1")
    shift
  done
  # An automated release is only valid against an already running production DB.
  [[ -n $("${compose[@]}" ps --status running -q db) ]] || { echo 'Existing production database was not found.' >&2; exit 1; }
  "${compose[@]}" exec -T db sh -ec 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT 1 FROM \"_prisma_migrations\" LIMIT 1" >/dev/null'
  for image in "${images[@]}"; do
    docker pull "$image"
    revision=$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$image")
    [[ $revision == "$sha" ]] || { echo 'Image revision mismatch.' >&2; exit 1; }
  done
  mkdir -p .releases
  state=$(mktemp -d ".releases/$sha.XXXXXXXX")
  previous="$PWD/$state/previous"; next="$PWD/$state/candidate"
  mkdir -p "$previous/deploy" "$next/deploy"
  cp .env.production "$previous/"
  container=$(docker create "${images[1]}")
  for file in "${files[@]}"; do
    cp -- "$file" "$previous/$file"
    docker cp "$container:/app/$file" "$next/$file"
  done
  docker rm "$container" >/dev/null; container=''
  python3 deploy/release_config.py env .env.production "$next/.env.production" "${images[@]}"
  candidate=(docker compose --project-directory "$PWD" --env-file "$next/.env.production" -f "$next/docker-compose.prod.yml")
  "${compose[@]}" --profile tools config --format json | python3 deploy/release_config.py storage > "$previous/mounts.json"
  "${candidate[@]}" --profile tools config --format json | python3 deploy/release_config.py storage > "$next/mounts.json"
  cmp -s "$previous/mounts.json" "$next/mounts.json" || { echo 'Storage or project identity changed. Review the infrastructure change manually.' >&2; exit 1; }
  "${candidate[@]}" run --rm --no-deps -v "$next/Caddyfile:/etc/caddy/Caddyfile:ro" caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
else
  [[ $# == 0 ]] || exit 64
  while read -r image; do docker image inspect "$image" >/dev/null 2>&1 || docker pull "$image"; done < <("${compose[@]}" --profile tools config --images | sort -u)
  "${compose[@]}" run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
  "${compose[@]}" up -d --wait db
fi

has_tables=$("${compose[@]}" exec -T db sh -ec 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema = '\''public'\''"')
[[ $has_tables =~ ^[0-9]+$ ]] || exit 1
if $release && [[ $has_tables == 0 ]]; then echo 'Refusing empty production database.' >&2; exit 1; fi
running=$("${compose[@]}" ps --services --status running | awk '/^(app|registry-checker|caddy)$/')
if [[ $has_tables != 0 ]]; then bash deploy/backup.sh --quiesce; fi
if $release; then
  # Survives a process kill or host reboot during activation.
  printf '%s\n' "$sha $previous" > .deploy-review-required
  activated=true
  for file in "${files[@]}" .env.production; do
    mode=644
    [[ $file != deploy/*.sh ]] || mode=755
    [[ $file != .env.production ]] || mode=600
    install -m "$mode" "$next/$file" "$file.release-next"
    mv -f -- "$file.release-next" "$file"
  done
fi
"${compose[@]}" stop app registry-checker caddy
migrating=true
"${compose[@]}" run --rm --no-deps ops npx --no-install prisma migrate deploy
# Index only the checked-in public corpus while the application is stopped.
# The existing migration/startup failure marker also covers an indexing failure.
"${compose[@]}" run --rm --no-deps --pull never -T ops timeout -k 10 300 node --import tsx scripts/assistant/index.ts
"${compose[@]}" run --rm --no-deps --user root --entrypoint sh ops -c 'chown -R 10001:10001 /app/storage'
"${compose[@]}" up -d --no-deps --force-recreate --wait --wait-timeout 240 registry-checker app caddy
bash deploy/verify.sh
if $release; then echo "$sha" > .deployed-revision.next; mv .deployed-revision.next .deployed-revision; rm -f .deploy-review-required; fi
