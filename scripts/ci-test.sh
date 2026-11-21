#!/usr/bin/env bash
# Execute only on a disposable localhost database. workbook-db resets its contents.
set -euo pipefail
cd "$(dirname "$0")/.."
node -e 'const d=new URL(process.env.DATABASE_URL),s=new URL(process.env.SITE_URL); if(d.hostname!=="127.0.0.1"||d.pathname!=="/nren_workbook_test"||s.origin!=="http://127.0.0.1:3000")process.exit(1)'
npm run lint
npx --no-install prisma generate
npx --no-install prisma migrate deploy
python -m unittest discover -s services/registry-checker
python -m unittest discover -s tests -p 'test_*.py'
node --import tsx --test tests/{workbook,registry-comparison,download-url,survey-import,tool-kind,public-navigation}.test.ts
node scripts/test-registry-proxy.mjs
node --import tsx --test --test-concurrency=1 tests/{release4-baseline-db,survey-import-db,workbook-db}.test.ts
npm run build
npx --no-install tsc --noEmit
python tests/serve-checker-fixture.py &
checker=$!
npm run start -- --hostname 127.0.0.1 &
app_pid=$!
trap 'kill "$app_pid" "$checker" 2>/dev/null || true' EXIT
curl -fsS --retry 30 --retry-delay 2 --retry-connrefused "$SITE_URL/api/health" >/dev/null
curl -fsSL --retry 10 --retry-connrefused "$SITE_URL/registry-checker/" >/dev/null
node tests/http-public-account.mjs
node --import tsx tests/browser-workbook.mjs
node tests/browser-viewer.mjs
node tests/browser-auth.mjs
node tests/browser-viewer-signup.mjs
node tests/browser-public-account.mjs
node --import tsx tests/browser-checker-integration.mjs
node --import tsx --test tests/audit-actions-db.test.ts
