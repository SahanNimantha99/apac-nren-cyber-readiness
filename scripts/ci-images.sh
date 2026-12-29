#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${GITHUB_SHA:?}" "${GITHUB_REPOSITORY:?}"
prefix="ghcr.io/${GITHUB_REPOSITORY,,}"
tag="sha-$GITHUB_SHA"
export APP_IMAGE="$prefix-app:$tag" OPS_IMAGE="$prefix-ops:$tag" CHECKER_IMAGE="$prefix-checker:$tag"
labels=(--label "org.opencontainers.image.source=https://github.com/$GITHUB_REPOSITORY" --label "org.opencontainers.image.revision=$GITHUB_SHA")
docker build --platform linux/amd64 "${labels[@]}" --target runner -t "$APP_IMAGE" .
docker build --platform linux/amd64 "${labels[@]}" --target ops -t "$OPS_IMAGE" .
docker build --platform linux/amd64 "${labels[@]}" -t "$CHECKER_IMAGE" services/registry-checker

# Smoke-test the exact local images before publishing. Compose secrets are synthetic and
# scoped to this temporary GitHub runner, including the database and the five volumes.
export COMPOSE_PROJECT_NAME=nren_image_test
export DOMAIN=ci.invalid ACME_EMAIL=ci@example.invalid POSTGRES_PASSWORD=ci-password
export DATABASE_URL=postgresql://nren:ci-password@db:5432/nren_readiness
export SESSION_SECRET=ephemeral-ci-session-secret-at-least-32-chars ENCRYPTION_KEY=ephemeral-ci-encryption-key-at-least-32-chars
export REGISTRY_CHECKER_SECRET=ephemeral-ci-checker-key-at-least-32-chars
export SMTP_HOST=localhost SMTP_USER=ci SMTP_PASS=ci MAIL_FROM=ci@example.invalid
compose=(docker compose -f docker-compose.prod.yml)
"${compose[@]}" config --quiet
"${compose[@]}" up -d --wait db
"${compose[@]}" run --rm --no-deps ops npx --no-install prisma migrate deploy
# Exercise the exact operations image with the same commands used on Lightsail.
# Re-index twice and verify all expected sections, then run retention maintenance.
# No live provider key is supplied and the assistant stays disabled.
"${compose[@]}" run --rm --no-deps --pull never -T ops timeout -k 10 300 node --import tsx scripts/assistant/index.ts
"${compose[@]}" run --rm --no-deps --pull never -T ops timeout -k 10 300 node --import tsx scripts/assistant/index.ts
"${compose[@]}" run --rm --no-deps --pull never -T ops timeout -k 10 300 node --import tsx scripts/assistant/verify-index.ts
"${compose[@]}" run --rm --no-deps --pull never -T ops timeout -k 10 300 node --import tsx scripts/assistant/maintain.ts
"${compose[@]}" exec -T db sh -ec 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) FROM \"Nren\""'
"${compose[@]}" up -d --wait --wait-timeout 240 registry-checker app
"${compose[@]}" exec -T app node -e 'fetch("http://127.0.0.1:3000/registry-checker").then(async r=>{if(!r.ok||!(await r.text()).includes("nh-login"))process.exit(1)})'
"${compose[@]}" run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
