#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
compose=(bash deploy/compose.sh)
"${compose[@]}" config --quiet
"${compose[@]}" ps
"${compose[@]}" exec -T app node -e 'fetch("http://127.0.0.1:3000/api/health").then(async r=>{if(!r.ok)throw Error("Database health failed");console.log("App/database health OK")}).catch(e=>{console.error(e.message);process.exit(1)})'
"${compose[@]}" exec -T registry-checker python -c 'import urllib.request; r=urllib.request.urlopen("http://127.0.0.1:8765/registry-checker/"); assert r.status == 200; print("Checker HTTP OK")'
"${compose[@]}" exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c '\''SELECT count(*) AS nren_count FROM "Nren"'\'''
domain=$("${compose[@]}" exec -T caddy printenv DOMAIN | tr -d '\r')
curl --fail --silent --show-error --max-time 20 --retry 4 --retry-all-errors "https://$domain/api/health"
page=$(curl --fail --silent --show-error --location --max-time 25 --retry 3 "https://$domain/registry-checker/")
[[ $page == *'class="nren-header"'* && $page == *'id="assessment"'* ]] || { echo 'Checker integration failed.' >&2; exit 1; }
echo
echo 'HTTP/TLS health checks passed. Complete the sign-in, MFA, email, permissions and workflow checks in docs/DEPLOY.md.'
