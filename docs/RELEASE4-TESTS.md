# Release 4 — targeted verification

Tested against the newly supplied clean Release 3 source and the final 2026 workbook, using disposable PostgreSQL 16 databases. No production database was accessed.

| Check | Result |
|---|---|
| Next.js production build, type checking and lint stage | Passed |
| Workbook, original survey coding, redirect and Registry comparison unit tests | 24 passed |
| Original baseline integration | 10 forms, 9 NRENs, 171 answers; all scored; original duplicate handling verified |
| Source comparison | All 190 scored cells in the original ten forms match the new workbook after normalization |
| Expanded baseline integration | 16 forms, 15 NRENs; six added; 27 identities retained; original nine records unchanged |
| Idempotence and privacy | Repeat import unchanged, including audit count; consent unchanged; hidden result excluded from public calculation |
| Automatic statistics | Regional index 51.1 → 52.4; seven domain means checked against database scores |
| Expanded results browser test | Six scorecards, 15 heat-map scores, 12 nonrespondents, mobile layout, anonymous identities, reports/CSV passed |
| Tool-download route in production-mode Next.js | Relative and legacy internal redirects use public HTTPS; external links retained; unsafe destination rejected; counters increment only on valid redirects |
| Review validation | Missing answers and missing return comment display inline; no unhandled validation error screen; submission remains unapproved |
| Workbook database migration regression | Dry run, rollback, remapping, privacy and repeat safety passed |
| Annual assessment browser regression | Prefill, evidence, submit, return/resubmit, reviewer adjustment, approval, previous-year preservation, locked approval and CSV passed |
| Viewer browser regression | Named read-only access, protected routes, safe export, revocation and forged-action rejection passed |
| Viewer signup regression | Request, admin approval, no extra NREN created and MFA boundary passed |
| Authentication browser regression | Real password rejection, bcrypt login, encrypted TOTP enrollment, MFA stage isolation and logout passed |
| Registry Checker integration | Real Next.js proxy to Python, eight findings, report downloads, access control and theme/header/responsive regressions passed; external upstreams simulated |
| Python tests | 57 discovered: 56 passed, 1 existing optional test skipped |
| Production configuration tests | 2 passed; existing keys preserved, overwrite refused, invalid domain rejected |
| Static deployment checks | Only Caddy publishes 443; PostgreSQL volume retained; deployment Bash scripts pass syntax checks |
| Action database regressions | Atomic save/approval, future rounds, Viewer protection and auth races passed |

The existing scoring core, public aggregation queries, schema, session authorization, original free-text coding and Python service were checked byte-for-byte against Release 3 and are unchanged.

## Repeat the unit tests

```bash
npm ci
node --import tsx --test tests/workbook.test.ts tests/survey-import.test.ts tests/download-url.test.ts tests/registry-comparison.test.ts
npm run build
python -m unittest discover -s services/registry-checker -p 'test*.py'
python -m unittest discover -s tests -p 'test_deploy_config.py'
```

The database/browser tests are deliberately opt-in. They reset a database named `nren_workbook_test` and must NEVER use your application database. Use disposable PostgreSQL 16; set DATABASE_URL to that test database. Set SURVEY_TEST_FILE to the original Forms-export workbook and SURVEY_FINAL_FILE to the new final workbook. Apply committed migrations there, run `tests/survey-import-db.test.ts`, then `tests/release4-baseline-db.test.ts` sequentially. The expanded test expects the original test's nine-record fixtures. Browser tests additionally require a local production server, Playwright/Chromium and the documented fixture environment in their file headers. `browser-release4.mjs` uses SITE_URL for the local test origin; its server uses the real public SITE_URL so redirect behavior is tested behind an internal request origin.

## Limits

Docker Engine, Windows PowerShell, AWS and live SMTP were not available in this execution environment. Docker images were not built here; run the provided Windows build command before upload. Compose was inspected statically, not started here. Live external registry availability, AWS resources, DNS, TLS issuance, mail delivery and Restic/S3 connectivity remain server-side deployment checks. The browser tests used a production Next.js build and a real disposable PostgreSQL database, with synthetic accounts and offline registry upstream fixtures. No claim of live deployment or production import is made.
