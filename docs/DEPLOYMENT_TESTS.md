# Release verification — 12 November 2026

Baseline: `apac-nren-cyber-readiness-toolkit(3).zip`. No Render/Supabase or Cloudflare files were used as the architecture baseline. Only the Viewer feature was carried forward into the original application.

## Executed and passed

| Check | Result |
|---|---|
| Clean `npm ci`, production `next build` | Passed; TypeScript and build lint checks passed |
| Workbook and survey policy unit tests plus PostgreSQL migration regression | 16 tests passed |
| Original private workbook import | Passed: 10 responses, 9 NRENs, 171 answers, 18 nonrespondents; repeat import and transaction protection verified |
| Public self-assessment browser checks | All 19 questions / 95 labels; scoring, partial answers, privacy, reset, mobile and print passed |
| Assessment/approval browser checks | Editor and approver flow, evidence requirement, admin queue, return/resubmit, reviewer correction, approval locking, score/CSV generation and prior-year preservation passed |
| Forced approval failure | Rolled back answer adjustment, score and submission status together |
| Viewer browser checks | Named results, CSV, public anonymity, blocked admin and NREN-only routes, denied private evidence/raw history, session revocation passed |
| Viewer forged admin action | Reused a real admin role-change form with a Viewer session; elevation was rejected and database role stayed VIEWER |
| Real authentication | Wrong-password rejection, bcrypt password sign-in, encrypted TOTP enrolment, MFA-stage isolation, full sign-in and logout passed |
| Standalone server | Started from `.next/standalone/server.js`; authentication/MFA and database health passed with `--max-old-space-size=256` |
| Python checker | All 51 tests passed, including the original private workbook, all eight sections, report generation, manual reviews, CSRF, isolation, restricted redirects and Viewer denial |
| Next.js checker proxy | Identity signing, spoof rejection, cookie filtering, CSRF, POST/response forwarding and outage handling passed |
| Production Compose | Parsed with Docker Compose v2.39.4. HTTPS-only published port, restart policies, persistent mounts, no server build directives and memory budgets checked |
| Caddy configuration | `caddy validate` passed; HTTPS-only listener and TLS-ALPN configuration accepted |
| Environment configuration | Original secrets preserved, existing file cannot be overwritten, mode 600, invalid domain leaves no file: 2 tests passed |
| Shell scripts | All passed `bash -n` syntax validation |

The browser/database tests ran against a disposable local PostgreSQL 18 test engine. Production is configured for PostgreSQL 16, matching the original application's deployment major version. The standalone test used the workspace's Node runtime; the Docker image uses Node 22 Alpine.

## Not executed in this workspace

There is no Docker daemon or permission to run containers here. Therefore **Docker image builds, container startup/health/volume ownership, actual PostgreSQL 16 operation under Docker and 1 GB cgroup limits were not executed here**. The Windows build script and target `deploy/verify.sh` must pass before production acceptance.

No AWS account, domain/DNS, SMTP or off-server repository was connected. Public certificate issuance, email delivery, S3 credentials/policy, automated backups and a full off-server disaster restore remain target-environment checks. Backup/restore scripts were reviewed and syntax-checked, not exercised against a live off-server repository.

The checker tests use controlled upstream fixtures for repeatable results. Third-party registries can be unavailable or change their formats; all eight checks retain their existing handling of those conditions. Live external checker-source availability was not re-certified for this delivery.

The memory settings are an initial configuration for light usage. A 256 MB heap test is not proof that the complete stack will always fit in 1 GB. Monitor RAM, swap, OOM events and disk after deployment.

## Running the checks yourself

- `npm ci` then `npm run build`.
- `npm run test:workbook`.
- `node --import tsx --test tests/survey-import.test.ts`.
- Install `services/registry-checker/requirements.txt`, then `python -m unittest discover -s services/registry-checker -p 'test*.py'`. Set `NREN_TEST_SURVEY` to the private workbook to include its integration test.
- `node scripts/test-registry-proxy.mjs`.
- `python -m unittest discover -s tests -p test_deploy_config.py`.
- Database/browser regressions require a **disposable database named `nren_workbook_test`**. `tests/workbook-db.test.ts` resets that fixture database. Never point it at production. Run it before `tests/browser-workbook.mjs` and `tests/browser-viewer.mjs`; run `tests/browser-auth.mjs` with an explicit test `ENCRYPTION_KEY`. Browser tests accept `PLAYWRIGHT_MODULE` and `CHROMIUM_EXECUTABLE`.
- Build the release with `deploy/build-release.ps1` (Windows Docker Desktop), then follow the target acceptance checks in `docs/DEPLOY.md`.
