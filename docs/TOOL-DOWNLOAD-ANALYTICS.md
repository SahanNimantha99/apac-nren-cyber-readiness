# Tool download analytics

## Install on Windows

Use the supplied project as the base. Extract the copy-over ZIP into a temporary directory. Copy its contents over the existing project root containing package.json and merge matching folders. Keep the existing .git, .env, private survey, and storage. Review the changes on a local branch.

Use Node 22.13 or newer in the 22.x series, Docker Desktop, and Python 3 for geolocation preparation and the unit test. From the project directory in PowerShell, check that your existing .env uses the **development** PostgreSQL instance. Then run:

~~~powershell
docker compose up -d
npm.cmd ci
npx.cmd prisma migrate deploy
npm.cmd test
New-Item -ItemType Directory -Force storage/analytics | Out-Null
'{"enabled":true,"proxy":"direct","ipDays":30,"detailDays":365}' | Set-Content -Encoding ascii storage/analytics/policy.json
npm.cmd run dev
~~~

Open http://localhost:3000/tools. Click a published download or Open checker. Sign in as an Admin and open **Site → Tool download analytics**. A localhost request should show Unknown for location and IP. To test the authenticated flow, use the tools link while signed in and open Individual user history. The actual client address on localhost is loopback.

## What gets recorded

Every published tool continues through GET /tools/[slug]/download. The redirect is resolved with the existing download URL validator. HEAD, prefetch, preview and React Server Component fetches are excluded. Anonymous access stays public. The server-side getCurrentUser check validates a full session, active account and current session version. All roles are eligible. The optional NREN comes from the existing account relationship.

The page issues an opaque per-link UUID for fallback navigation. The interactive link generates a fresh UUID on activation. A retried URL with the same UUID and tool produces one event and one counter increment. The unique constraint and transaction serialize competing inserts. A manually entered legacy URL with no request key is counted once per qualifying GET. Two independent, identical keyless GETs cannot be distinguished safely from two legitimate requests. There is no visitor identifier, IP-based deduplication or tracking cookie. Requests to the final static file URL or direct visits to the checker bypass the Tools-page redirect.

The ToolAccess row contains the event kind, UTC timestamp, stable tool/account keys, optional foreign keys and snapshots of the displayed tool name and available account identity. Renames do not rewrite history. Deleting a tool/account clears its foreign key and snapshots expire under the retention policy. Account history can also be explicitly erased. An IP is never used to associate events with a person, NREN or university.

A checker launch is an access event. An ordinary file redirect is a download request. Neither proves that the target loaded, that the user saved a file or that a checker run completed. Existing aggregate Tool.downloads values are preserved. New rows start at activation. The overview reports retained individual events and separately labels the cumulative counter over current tools. When detailed recording is disabled or an analytics write fails, the redirect still uses its original counter on a best-effort basis. Failure to load the original tool from PostgreSQL is an existing site dependency.

Indexes support retention, IP equality, chronological activity, per-tool and per-account history. Summary counts and grouping execute in PostgreSQL. Tables and account selection page there in groups of 25. Text searches are bounded, parameterized, escaped substring comparisons over the retention window. Retention and expected traffic bound those scans. The tool ranking resolves the saved names for at most ten top IDs. No new always-on worker is required.

## Configuration and trusted proxy

No new environment variable, GitHub secret, DNS record, paid service or container is required. Existing DATABASE_URL, SESSION_SECRET, ENCRYPTION_KEY and SITE_URL retain their current meanings. The last two also protect short-lived IP search parameters and the reveal endpoint's origin check.

The server reads storage/analytics/policy.json on each tool request. A missing, malformed or disabled policy keeps the existing public redirect and counter active without recording individual events. Supported keys:

| Key | Meaning |
|---|---|
| enabled | Set true after owner review. Set false to pause new detailed events. |
| proxy | Use direct for next dev. Use docker-caddy only for the supplied production topology. |
| ipDays | Integer 0–30. Zero disables IP storage and geographic lookup. |
| detailDays | Integer 1–365. Full IP lifetime is also capped by this value. |

Durations are assigned when a new record is created. A shorter policy applied later affects new rows. For an immediate reduction affecting old rows, run the bounded deadline update below through the existing database administration procedure with approved day values. Never increase existing deadlines.

~~~sql
-- Example reduction to seven IP days and 90 detail days
UPDATE "ToolAccess"
SET "ipExpiresAt" = LEAST("ipExpiresAt", "at" + interval '7 days')
WHERE "ipExpiresAt" > "at" + interval '7 days';
UPDATE "ToolAccess"
SET "expiresAt" = LEAST("expiresAt", "at" + interval '90 days')
WHERE "expiresAt" > "at" + interval '90 days';
~~~

Node's incoming HTTP request instrumentation retains the socket peer and Caddy's forwarded address only for the lifetime of the request. It replaces any caller-supplied internal handle. Missing or unverified peer data produces Unknown. In direct mode only the TCP peer is considered. In docker-caddy mode the peer must match the address returned by Docker DNS for the caddy service and the forwarded value must be a single valid public IP. Caddy's existing default proxy behavior discards untrusted incoming forwarded values. No public app port, CDN, extra trusted proxy, or manually supplied X-Real-IP is assumed. Review this boundary again if the topology changes. The direct peer is normalized for IPv4-mapped IPv6. Local and special-use ranges are excluded.

UA classification uses Next.js userAgent with input length and character checks. The module retains browser, OS, versions and device class only. Strings can be missing, spoofed or unrecognized. No raw UA, coordinates, request payloads, uploaded files, full headers, cross-site identifiers or precise location are stored.

## Prepare and refresh local city data

DB-IP City Lite publishes a free IPv4/IPv6 snapshot each month under Creative Commons Attribution 4.0. The publisher requires a link to DB-IP on pages that use or display results. The dashboard includes that link. The Lite edition has reduced accuracy and coverage. The conversion selects the endpoint ranges, country, region and city, and discards coordinates. All lookup runs locally. No visitor address is sent to DB-IP.

1. On a workstation, open the official City Lite download page, accept the terms, and download the **CSV.GZ** release. Check the compressed file against the publisher's checksum for the exact release (PowerShell Get-FileHash with the published algorithm). Obtain the release over HTTPS. Record the release month for maintenance.
2. Convert it once with Python 3. The streaming importer writes a temporary SQLite B-tree on disk, then replaces the output atomically. Allow disk space for the compressed source, the old index and the new index during updates. Names are English. A missing or unreadable index produces Unknown without blocking access.
3. Repeat after each monthly release. Prepare the index off Lightsail to keep import CPU and temporary disk use off the 1 GB host.

~~~powershell
$feed = Get-Item "$HOME/Downloads/dbip-city-lite-YYYY-MM.csv.gz"
Get-FileHash -Algorithm SHA1 $feed
py -3 scripts/prepare-tool-geolocation.py $feed.FullName storage/analytics/city.sqlite
~~~

Provider and implementation references:

- [DB-IP Lite licence, attribution and update schedule](https://db-ip.com/db/lite.php)
- [City Lite releases and checksums](https://db-ip.com/db/download/ip-to-city-lite)
- [CSV field order](https://db-ip.com/db/format/ip-to-city-lite/csv.html)
- [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/)
- [Next.js request userAgent](https://nextjs.org/docs/app/api-reference/functions/userAgent)
- [Caddy forwarded-header defaults](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#defaults)

## Production activation on Lightsail

Review the notice at /privacy, retention settings, responsible contact, authorization to collect identities and IPs, any required consent, and backup retention with the project owner before enabling. Where prior consent is required, leave detailed collection disabled until an appropriate consent mechanism is approved. IP retention can be disabled independently. In particular, verify the configured legitimate purpose, user notification and treatment of data across jurisdictions. This module adds no consent assumption to the login session.

After an approved release through the ordinary pipeline, its existing Prisma migrate deploy step creates the new table and indexes without resetting other tables. The production Caddyfile, Compose file, workflow, backups, deploy scripts, SSH gates and Registry Checker do not require edits. The policy and optional index live in the existing storage volume. Upload the prepared city.sqlite to the host via your existing administrative transfer mechanism. Confirm disk space and available backup quota first. Changes to the city index are included in the existing storage backup and can increase S3 usage. The feature does not purchase services.

In the existing installation directory on Ubuntu (usually ~/nren), using the server administrator account:

~~~bash
cd ~/nren
sudo bash deploy/compose.sh ps
sudo bash deploy/compose.sh exec -T app mkdir -p /app/storage/analytics
# Place the complete local index in ~/city.sqlite before these commands.
sudo bash deploy/compose.sh exec -T app sh -ec 'cat > /app/storage/analytics/city.next && mv /app/storage/analytics/city.next /app/storage/analytics/city.sqlite' < "$HOME/city.sqlite"
sudo bash deploy/compose.sh exec -T app sh -ec 'umask 077; cat > /app/storage/analytics/policy.next && mv /app/storage/analytics/policy.next /app/storage/analytics/policy.json' <<'JSON'
{"enabled":true,"proxy":"docker-caddy","ipDays":30,"detailDays":365}
JSON
~~~

Use the same index installation command for monthly updates. The application opens the local read-only index for a single indexed range lookup. It does not load the entire database into RAM. After an authorized test from a known public network, open the corresponding event as Admin, compare the masked prefix, then verify one audited reveal if needed. Expect Unknown for unrecognized networks. Registry Checker requests through the Tools page should say Checker launch. Verify public visitors can still request a file.

## Privacy controls, erasure and recovery

All views, including event details and user history, check Admin on the server. The server actions independently require Admin. Full IP reveal is a same-origin POST, served as private, no-store plain text after the audit write succeeds. IP lookup uses a server action; the URL carries only an encrypted, Admin-bound, 15-minute search value. Audit entries record who searched/revealed and the reveal event ID, without logging the raw address. Ordinary name/email filter values can appear in the administrator's local browser history. Use appropriate admin-device controls and avoid sharing filter URLs.

Expired addresses are excluded from reveal, search and display immediately at their recorded deadline. Expired event details are excluded from dashboard queries. The Node process clears expired addresses and deletes expired rows on startup and every minute, including while collection is paused and when there are no public requests. If the server or database is offline, physical cleanup resumes when available. The existing lifetime counter is independent of event erasure. From event details, confirm Delete this event. From Individual user history, confirm Delete this account’s analytics history. Each erasure is audited. Handle shared-IP requests carefully; an IP alone does not identify a person.

Backups remain subject to the existing backup policy. Document outstanding erasure requests outside the analytics system as appropriate and reapply them to a restored backup before reopening access. To pause, remove only storage/analytics/policy.json in the app container or set enabled to false. This takes effect on the next request. For a code rollback, pause first, follow the existing approved deployment recovery process and leave the additive migration in place. A rollback to pre-analytics code stops the cleanup timer. Purge or expire the retained analytics under an approved maintenance plan before an extended rollback. The module does not alter backups or reset production data.

## Reproduce the tests

For existing CI setup, see docs/AUTOMATIC-DEPLOYMENT.md. The repository's ordinary npm test now includes the fast analytics suite. The following additional HTTP and browser checks must run separately against a **disposable local** database and production build. They check the exact local origin and database name. Use a separate project copy for these tests, with synthetic secrets and its own storage/analytics policy. The HTTP suite temporarily induces an analytics INSERT failure on its own test tool. Never point any test at production.

In a PowerShell test terminal, start a disposable PostgreSQL container and set test-only environment variables:

~~~powershell
docker run --name toolkit-analytics-test -d -p 127.0.0.1:55432:5432 -e POSTGRES_USER=nren -e POSTGRES_PASSWORD=disposable-ci -e POSTGRES_DB=nren_workbook_test postgres:16-alpine
$env:DATABASE_URL='postgresql://nren:disposable-ci@127.0.0.1:55432/nren_workbook_test'
$env:SITE_URL='http://127.0.0.1:3000'
$env:SESSION_SECRET='synthetic-session-secret-only-for-ci-runs'
$env:ENCRYPTION_KEY='synthetic-encryption-key-only-for-ci-runs'
$env:NREN_SURVEY_SECRET=$env:SESSION_SECRET
$env:REGISTRY_CHECKER_URL='http://127.0.0.1:8778'
New-Item -ItemType Directory -Force storage/analytics | Out-Null
'{"enabled":true,"proxy":"direct","ipDays":30,"detailDays":365}' | Set-Content -Encoding ascii storage/analytics/policy.json
npm.cmd ci
npx.cmd prisma migrate deploy
npm.cmd test
npm.cmd run lint
npm.cmd run build
npx.cmd tsc --noEmit
$ui=Join-Path $env:TEMP 'toolkit-analytics-playwright'
npm.cmd install --prefix $ui playwright@1.56.1
& "$ui/node_modules/.bin/playwright.cmd" install chromium
$env:PLAYWRIGHT_MODULE=([System.Uri](Resolve-Path "$ui/node_modules/playwright/index.mjs").Path).AbsoluteUri
# The child server inherits the disposable DB URL and test credentials.
$app=Start-Process -FilePath node -ArgumentList 'node_modules/next/dist/bin/next','start','--hostname','127.0.0.1' -PassThru
~~~

Wait for http://127.0.0.1:3000/api/health to respond. Use the same terminal:

~~~powershell
node --import tsx tests/http-tool-analytics.mjs
node tests/browser-tool-analytics.mjs
node --import tsx tests/http-tool-analytics.mjs
Stop-Process -Id $app.Id
docker stop toolkit-analytics-test
~~~

The full existing suite additionally starts a checker fixture and exercises workbook, survey and news workflows. Use the existing Bash CI test instructions for that suite. Close the test terminal before returning to your usual development database.
