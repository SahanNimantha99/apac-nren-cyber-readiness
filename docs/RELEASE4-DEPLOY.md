# Release 4 — update an existing Release 3 installation

This release extends the historical 2026 baseline. It does not require six portal approvals. Code deployment and data import are separate operations. Copying the Excel file into `data/private` alone does not import it.

Keep the project in its existing folder on both Windows and Lightsail. Changing the Docker Compose project directory/name can select different database volumes. Keep your existing `.env`, `.env.production`, `.backup.env`, encryption/session/checker secrets, private files and Docker volumes. Do not run reset, seed, bootstrap, configure or import-existing for this upgrade. There are no new database migrations.

## 1. Run locally on Windows

1. Extract the ZIP elsewhere. Copy the contents of its `apac-nren-cyber-readiness-toolkit` folder into your existing Release 3 project folder and replace matching source files. Do not copy `PRIVATE-REPORTS` onto the website or into Git. Stop the old `npm run dev` terminal with Ctrl+C first.
2. Start Docker Desktop. Open **Command Prompt**, not PowerShell, in your existing project folder. Run:

```bat
docker compose up -d db
if not exist data\private mkdir data\private
docker compose exec -T db pg_dump -U nren --format=custom --no-owner --no-acl nren_readiness > data\private\before-release4.dump
```

Confirm the backup command completed successfully and the file is nonempty. These database credentials are the existing development Compose defaults. Do not use this command against production.

3. Keep your existing `.env`. Its local `DATABASE_URL` should still point to your local PostgreSQL, `SITE_URL` should be `http://localhost:3000`, and `REGISTRY_CHECKER_URL` should be `http://127.0.0.1:8765`. Keep all existing secrets. Then:

```bat
npm ci
npx prisma migrate deploy
npm run test:workbook
node --import tsx --test tests/survey-import.test.ts tests/download-url.test.ts tests/registry-comparison.test.ts
docker compose up -d
```

4. Copy the supplied **final 2026 data workbook** into `data\private` and name that copy `survey-2026-final.xlsx`. Do not substitute the self-assessment workbook. Run:

```bat
npm run import:survey -- "data/private/survey-2026-final.xlsx" --dry-run
```

Expected on the clean Release 3 database: **15 NRENs from 16 responses**, nine existing approved results preserved, six new baseline results. Private details are written to `data/private/survey-import-report-2026.json`. Dry run changes no database records. Existing approved results are preserved; a repeat after import preserves all 15.

If the command reports an existing pending/incomplete record, stop. That database contains records from another workflow or the failed release. Do not delete them, reset the database or approve them just to get past the guard. This clean-baseline update deliberately does not overwrite such records. Keep the error/report for investigation.

5. If the dry run succeeds:

```bat
npm run import:survey -- "data/private/survey-2026-final.xlsx"
npm run dev
```

Open **http://localhost:3000**. Sign in with your existing account. On a published 2026 round, results update automatically. A closed/unpublished round retains its existing publication status; use the ordinary round publication control only when you intend to publish the whole round. No individual approvals or manual recalculation are required for these imports. Public names remain subject to consent.

Check Results, the six scorecards (anonymous where required), admin reports/CSV and a tool download. On an otherwise unchanged eligible baseline: 15 scored respondents, 12 nonrespondents, regional average 52.4/100. The existing UI rounds some displays to whole numbers, so the headline can show **52**. The private report retains precision.

## 2. Build on your Windows PC

Docker Desktop must be running. The local Compose services do not need to be running for image builds.

```bat
powershell -ExecutionPolicy Bypass -File deploy/build-release.ps1 -Tag release4 -SkipChecker
```

This builds only **nren-app:release4** and **nren-ops:release4**, and saves `deploy-images-release4.tar`. The Python code is unchanged: keep **nren-checker:release3**. Do not build on the 1 GB server. Do not upload `node_modules`, `.next`, local database dumps or your local `.env`.

## 3. Deploy code to your existing Lightsail server

The domain, Lightsail instance, Caddy and persistent volumes are already configured. No AWS or DNS changes are required for this update. Continue using `https://nrenreadiness.org`.

1. Open SSH in your **existing production project directory**, the one containing `.env.production` and `deploy/compose.sh`. Before replacing files, run the existing off-server backup:

```bash
bash deploy/backup.sh
```

Do not proceed if the encrypted Restic/S3 backup fails. Preserve the release3 images and your original environment files.

2. In WinSCP, upload the updated project source into that same directory, replacing matching source files. Leave `.env.production`, `.backup.env`, private data, storage and backups intact. Upload `deploy-images-release4.tar` there. Keep the confidential reports off the public server. The new importer coding file under `scripts/` is part of the source and operations image.

3. In SSH:

```bash
docker load -i deploy-images-release4.tar
nano .env.production
```

Change only these image selections:

```dotenv
APP_IMAGE=nren-app:release4
OPS_IMAGE=nren-ops:release4
CHECKER_IMAGE=nren-checker:release3
```

Do not regenerate or change the database password, database URL, session secret, encryption key, checker secret, mail settings or domain. The production Compose file derives `SITE_URL=https://nrenreadiness.org` from your existing `DOMAIN=nrenreadiness.org`.

4. Deploy and verify:

```bash
bash deploy/deploy.sh
bash deploy/verify.sh
```

The existing deployment script validates configuration, backs up, runs `prisma migrate deploy` and restarts the services using the existing volumes. It does not import survey data. Allow a short maintenance interruption. Test HTTPS, sign-in/MFA and tool downloads before the separate import.

## 4. Import the six historical baseline respondents in production

1. Upload `survey-2026-final.xlsx` separately using WinSCP into the existing server's `data/private/` directory. Keep the original workbook if the checker still uses it; do not rename or remove it.
2. Take another off-server backup:

```bash
bash deploy/backup.sh
```

3. For the short import window, stop the app and checker to leave RAM available for the operations container. Caddy and PostgreSQL remain running:

```bash
bash deploy/compose.sh stop app registry-checker
bash deploy/compose.sh run --rm --no-deps ops npm run import:survey -- /app/data/private/survey-2026-final.xlsx --dry-run
```

Check the output: 15 respondents, no unknown answers or unmatched NRENs, and the original nine preserved. On a repeat import, all 15 should be preserved. If anything fails, restart the unchanged database-backed application with the restart command below and do not apply the import.

4. Apply only after a successful dry run:

```bash
bash deploy/compose.sh run --rm --no-deps ops npm run import:survey -- /app/data/private/survey-2026-final.xlsx
bash deploy/compose.sh up -d --wait --wait-timeout 180 app registry-checker
bash deploy/verify.sh
```

Always run the restart command even if an import command fails. The importer writes the new six in one database transaction and leaves existing approved records, accounts, MFA, consent and historical scores alone. Running it again is safe. Download the private JSON report using WinSCP if needed; do not put it in Git or public downloads.

5. Refresh Results and the admin reports. No six-item review queue should appear. Verify 27 registered NRENs and the expected eligible results; public counts may be lower than 15 if existing consent is HIDDEN or results are unpublished. Anonymous respondents remain anonymous. Check one Registry Checker comparison and download.

6. After verification, run `bash deploy/backup.sh` again to capture the successful import off-server.

## Rollback

For a code-only rollback, restore the previous source files and set APP_IMAGE and OPS_IMAGE back to `release3`; leave CHECKER_IMAGE at `release3`, then run `bash deploy/deploy.sh`. Do not delete volumes. The historical baseline additions use the existing schema and record types; rolling back code does not require resetting data. If data recovery is genuinely required, use the existing documented Restic restore procedure with the matching original keys and a confirmed backup. Never restore a local development database over production.

## Test limits

The Next.js production build and disposable PostgreSQL/browser tests passed in the build environment. Docker Engine, PowerShell, AWS and live SMTP were not available here, so the two image builds and live deployment health checks must run on your PC/server. Registry upstream network responses were simulated for repeatable integration tests; all eight execution/reporting paths were exercised. No production server or database was modified during this work.
