# Updating the existing Lightsail site

Keep your existing server, domain, Compose project, PostgreSQL volume, private files and secrets. This is a code update, with **no new migrations, seeds or survey imports**. App and checker must be updated together. Download needed checker reports before restarting: running/in-memory jobs will be lost.

## 1. Back up your Windows project

Stop your local website (Ctrl+C). In PowerShell inside the current project folder:

```powershell
robocopy . ..\apac-nren-before-audit /E /XD node_modules .next .git /XF deploy-images*.tar
```

Robocopy codes 0–7 normally mean success; 8+ means an error. This private backup includes environment/private/storage files, but not the Docker database volume. Use your existing local database backup procedure separately if needed. Never upload the local database to production.

## 2. Copy the updated source

Extract the supplied ZIP separately. Open its inner `apac-nren-cyber-readiness-toolkit` folder and copy its contents into your existing project, replacing matching source files.

Do not delete the original project first. Do not use `/MIR`. The ZIP excludes `.env`, `.env.production`, `.backup.env`, `data/private`, `storage`, database dumps, credentials and build outputs. Keep your existing copies. See `AUDIT_CHANGED_FILES.txt`.

## 3. Check locally

Start Docker Desktop using Linux containers. In the project folder:

```powershell
docker compose up -d --build db mailpit registry-checker
npm ci
npm run test:workbook
node --import tsx --test tests/registry-comparison.test.ts tests/survey-import.test.ts
node scripts/test-registry-proxy.mjs
npm run lint
npx prisma validate
npm run build
npm run dev
```

If Python is installed, also run:

```powershell
py -m pip install -r services/registry-checker/requirements.txt
py -m unittest discover -s services/registry-checker -v
```

Open `http://localhost:3000`. Use local dummy accounts to check the assessment workflow, Viewer request/approval and theme navigation. Access the checker through Next.js, not directly through port 8765. Keep the original baseline Excel in `data/private` if needed for fallback.

Database regression files require a separate disposable database named `nren_workbook_test`. They reset fixture data. Never run them against your ordinary development or production database.

## 4. Build the release on Windows

Stop the local website. Docker Desktop must still be running:

```powershell
powershell -ExecutionPolicy Bypass -File deploy/build-release.ps1 -Tag audit1
```

Use a new tag if `audit1` has already been used. This creates `nren-app:audit1`, `nren-ops:audit1`, `nren-checker:audit1` and `deploy-images-audit1.tar`. Build on Windows, not the 1 GB server.

## 5. Back up the existing production deployment

SSH into the existing Lightsail server. Change into the existing deployment directory containing `.env.production` and `deploy/compose.sh`. Do not create a new Compose project.

```bash
pwd
bash deploy/compose.sh ps
umask 077
cp .env.production .env.production.before-audit1
cp docker-compose.prod.yml docker-compose.prod.yml.before-audit1
bash deploy/compose.sh images > images.before-audit1.txt
bash deploy/backup.sh
```

The Restic off-server backup and check must succeed. Stop if either fails. The script briefly stops/resumes app and checker for consistent database/files. Preserve `.backup.env` and the Restic password. The saved environment file contains your ACTUAL previous app/ops/checker tags; they may differ. Do not assume all were release2. Keep it private.

## 6. Transfer with WinSCP

Using your existing SFTP connection, send these to the same deployment directory:

- `deploy-images-audit1.tar`
- Updated `docker-compose.prod.yml`, uploaded as `docker-compose.prod.yml.audit1`

Do not transfer local environment files, databases, dummy users, evidence or private test exports.

On the server:

```bash
docker load -i deploy-images-audit1.tar
diff -u docker-compose.prod.yml docker-compose.prod.yml.audit1
```

The only intended Compose change is `NREN_REQUIRE_COMPARISON: "true"` under the registry-checker's environment. If that is the only difference:

```bash
cp docker-compose.prod.yml.audit1 docker-compose.prod.yml
```

If the server has custom settings, preserve them and add only that environment line with `nano docker-compose.prod.yml`.

Then:

```bash
nano .env.production
```

Change only:

```dotenv
APP_IMAGE=nren-app:audit1
OPS_IMAGE=nren-ops:audit1
CHECKER_IMAGE=nren-checker:audit1
```

Save with Ctrl+O, Enter; exit with Ctrl+X. Keep `COMPOSE_PROJECT_NAME`, database settings, `SESSION_SECRET`, `ENCRYPTION_KEY`, `REGISTRY_CHECKER_SECRET`, domain and SMTP settings unchanged. Do not rerun `configure.py` or generate new keys.

## 7. Validate and update

```bash
chmod 600 .env.production
bash deploy/compose.sh config --quiet
bash deploy/compose.sh run --rm --no-deps ops npx prisma migrate status
```

The schema should be up to date; this release adds no migrations. If old pending migrations appear, stop and review them against a protected backup restored to a disposable database before proceeding.

```bash
bash deploy/deploy.sh
bash deploy/verify.sh
```

The existing deployment script takes another backup, runs committed migrations and restarts versioned containers. It does not reset or seed. Never use `down -v`, `migrate reset`, `db push`, `db seed`, `bootstrap.sh`, `import-existing.sh` or a survey/workbook import for this update.

## 8. Check the site

On `https://nrenreadiness.org`:

- Sign in with existing credentials and authenticator; check roles and history.
- Check the public Project Viewer request form. Test approval using legitimate requests, not dummy production accounts. Pending requests must not sign in; approved users must complete 2FA.
- Check light/dark/system, navigation to/from the checker, Back/Forward, refresh and mobile menus.
- Logged out: run all eight checks without seeing private survey answers.
- As Admin or the authorized NREN user: verify the source year against its latest eligible approved assessment, including HTML/CSV downloads. Pending/returned years must not replace older approved records.
- Confirm NREN counts, historical scores, evidence, SMTP delivery and your backup timer. Do not create fake rounds or import local data to test production.

Diagnostics:

```bash
bash deploy/compose.sh ps
bash deploy/compose.sh logs --tail=80 app registry-checker
```

Review logs for private information before sharing them.

## 9. Roll back code if needed

Keep the old images until acceptance. In the same deployment directory:

```bash
cp .env.production.before-audit1 .env.production
cp docker-compose.prod.yml.before-audit1 docker-compose.prod.yml
chmod 600 .env.production
bash deploy/compose.sh config --quiet
bash deploy/compose.sh up -d --no-deps --wait app registry-checker
bash deploy/verify.sh
```

This restores the recorded image tags while retaining the current database and files. No database rollback is required. Do not replace new submissions with an old dump to undo code. Disaster recovery is separate: use `restore.sh` only on an empty target.

No AWS/DNS/firewall/HTTPS change is required. Keep public TCP 443 and restricted SSH; do not expose Next.js, Python, PostgreSQL or Mailpit.
