#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
exec 8>.deploy.lock
flock -n 8 || { echo 'Another deployment is running.'; exit 1; }
[[ -f .env.production ]] || { echo 'Run python3 deploy/configure.py first.'; exit 1; }
chmod 600 .env.production
mkdir -p data/private
compose=(bash deploy/compose.sh)
"${compose[@]}" config --quiet
# Images must already be loaded or pulled. No compilation on this server.
while read -r image; do docker image inspect "$image" >/dev/null 2>&1 || docker pull "$image"; done < <("${compose[@]}" --profile tools config --images | sort -u)
"${compose[@]}" run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
"${compose[@]}" up -d --wait db
has_tables=$("${compose[@]}" exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT count(*) FROM information_schema.tables WHERE table_schema = '\''public'\''"')
if [[ "$has_tables" != 0 ]]; then bash deploy/backup.sh; fi
"${compose[@]}" stop app registry-checker caddy
# migrate deploy applies committed migrations only. Never reset, db push or seed here.
"${compose[@]}" run --rm --no-deps ops npx prisma migrate deploy
# Named volumes may come from an older image with a different non-root UID.
"${compose[@]}" run --rm --no-deps --user root --entrypoint sh app -c 'chown -R 10001:10001 /app/storage'
"${compose[@]}" up -d --wait --wait-timeout 180 app registry-checker caddy
"${compose[@]}" ps
echo 'Containers started. Check HTTPS, sign-in, 2FA, email and a Registry Checker job before announcing the site.'
