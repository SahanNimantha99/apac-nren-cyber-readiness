# Verification report — 14 November 2026

Tests used synthetic accounts and a disposable PostgreSQL 16 database. No production service, database, secrets or original confidential responses were accessed. This is a tested source release, not a claim of complete production certification.

## Executed results

| Check | Result |
|---|---|
| Next.js production build | Passed |
| TypeScript | Passed |
| ESLint | Zero errors; one existing unused-variable warning in scripts/tool-handoff-export.mjs |
| Workbook, database, import and comparison tests | 20 passed, one skipped |
| Python checker suite | 56 passed, one skipped |
| Signed proxy regression script | Passed |
| Database action regression suite | Passed |
| Deployment configuration tests | Two passed |
| Deployment shell syntax and production YAML assertions | Passed |
| Public assessment browser | All 19 questions/95 options, complete/partial scoring, clear/restart, privacy, mobile and print passed |
| Approval workflow browser | Baseline/annual review queue, evidence, submit, return/resubmit, correction, atomic approval, history and CSV passed |
| Viewer permissions browser | Named results, route restrictions, safe export and account revocation passed |
| Viewer signup browser | Forged ADMIN rejected; PENDING request; organisation stored; no NREN created/linked; pending login blocked; admin approval; MFA boundary passed |
| Authentication browser | Password rejection/login, encrypted TOTP enrollment, MFA isolation, sign-in and logout passed |
| Checker integration browser | Real Next.js proxy to Python; latest approved year; pending/returned fallback; eight findings; five downloads; public confidentiality and logout denial passed |
| Theme and layout browser | Light/dark/system, history, refresh, cross-tab, header links, widths 390/768/1024/1440 passed |

The database action suite injects an answer-write failure and checks rollback, clearing draft answers, locked submissions, complete approval, reopening a round, Viewer protection from NREN team actions, concurrent login failures, stable MFA enrollment and single-use reset tokens. Approval failure also has a browser-triggered database rollback test. Screenshot inspection covered the checker desktop layout; automated overflow assertions cover all four widths.

Node 24, Python 3.12, PostgreSQL 16 and headless Chromium were used locally. The supplied Dockerfile continues to target Node 22. The test database was created from the existing migrations. No new migration was added.

## Limits and follow-up checks

- Docker is unavailable in this environment. Image builds, Docker Compose runtime, Caddy TLS, real Lightsail memory pressure and Restic off-server restore were not executed. Run the deployment guide checks on the developer PC and existing server.
- Registry upstream HTTP responses were simulated. This tests all eight result paths and reporting without relying on third-party uptime; it does not certify current external directory responses or coverage.
- The original confidential Excel workbook was absent. Two original-workbook-dependent tests were skipped. Synthetic workbook parsing/import tests and approved-database comparison tests passed. No production survey import was run.
- Real SMTP delivery was not tested. Mail is stubbed in action tests. Verify a request, approval and password-reset email after deployment. Production missing-SMTP handling no longer logs message bodies; some existing callers still display generic success when delivery fails.
- Files are written before the assessment database transaction. A failed save can leave an unreferenced evidence file, but answer/status changes roll back together.
- Existing question-bank administration edits help text only. Arbitrary future questionnaires require a separately reviewed versioned scoring/mapping change. The checker now refuses incompatible comparisons instead of guessing.
- This is not an independent penetration test or a load test. Keep off-server backups and monitor the 1 GB instance after rollout.

## Dependency audit

The full npm audit reports 11 findings: 8 moderate and 3 high, with no critical findings. The production-dependency audit reports 3 high findings in the Prisma CLI → @prisma/config → deepmerge-ts chain. These are not three separate root vulnerabilities. Prisma is a production-declared dependency and remains present in the operations image, so the release must not be described as having zero production advisories. The standalone web image only copies traced application dependencies and Prisma Client; its actual image contents were not audited here.

Other reported chains include TypeScript ESLint/minimatch and ExcelJS/uuid. The PostCSS override removed its earlier advisory chain. A Prisma major upgrade was not forced into this maintenance update. Review and test these dependency upgrades separately; do not use npm audit fix --force on the live deployment.

## Reproduction

Run the non-database commands in AUDIT_DEPLOYMENT.md. Database tests deliberately reset fixtures and require a separate disposable database named nren_workbook_test. Never point them at ordinary development or production data.

The browser scripts in tests use SITE_URL, DATABASE_URL and SESSION_SECRET for a local fixture application. They accept PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE for an installed browser. Run workbook-db.test.ts first to create fixtures, then browser-workbook.mjs, browser-viewer.mjs, browser-auth.mjs and browser-viewer-signup.mjs in that order. The checker integration also needs tests/serve-checker-fixture.py and REGISTRY_CHECKER_URL pointing to it. The fixture refuses non-local/non-test configuration. Run audit-actions-db.test.ts last. These test utilities are not production setup scripts.
