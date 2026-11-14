# Registry Checker

The website proxies /registry-checker to the private Python service. Keep Next.js and Python on matching release tags. Use docs/AUDIT_DEPLOYMENT.md for this update and the existing Lightsail guide for initial installation.

## Technical checks

All 27 catalog NRENs can run all eight checks, regardless of survey participation: RPKI coverage, route origin validation, domain DNSSEC, country DNSSEC context, FIRST, APCERT, Trusted Introducer and eduGAIN. Public registry findings support the assessment; they do not change workbook scores. Reports retain evidence and uncertainty.

## Confidential comparisons

Next.js selects the newest complete approved submission for the selected NREN, using that submission's saved question bank. Pending, returned, rejected, draft and incomplete records are skipped. Approved 2026 baseline data is eligible. If none exists, Python may use the original 2026 Excel file mounted read-only from data/private. No import occurs during a checker run.

A run uses one source year. The source/year appears in the interface and reports. If a future question or option mapping differs, the affected comparison is unavailable; the checker does not infer a score or borrow an older answer. Questions without a corresponding survey check show Not covered by survey. A confirmed missing response shows Survey not submitted. Source/database failures show Survey data unavailable.

Only admins may compare every NREN. Editors and Approvers may compare their own NREN. Project Viewers and public visitors can run the public checks without confidential answers. Viewer portal access is aggregate and read-only.

The proxy removes client-supplied comparison data and signs a short-lived, user/NREN-bound snapshot. Python verifies it. Production requires NREN_REQUIRE_COMPARISON=true and matching SESSION_SECRET/NREN_SURVEY_SECRET. Existing account/session checks protect private report downloads. Do not expose Python directly.

## Files and deployment

Keep the original Excel at data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx if fallback is needed. It is ignored by Git and must be transferred privately to the server, never placed under public or committed. Missing Excel does not prevent comparisons backed by eligible approved database submissions.

The catalog and option mapping are public reference definitions, not confidential responses. Python has no PostgreSQL connection. The database remains behind Next.js. Preserve all existing deployment secrets and volumes when updating. Download needed reports before a restart because in-memory jobs expire on restart.

## Tests

Run node scripts/test-registry-proxy.mjs, node --import tsx --test tests/registry-comparison.test.ts, and python -m unittest discover -s services/registry-checker -v. See AUDIT_TEST_REPORT.md for browser integration coverage and limits.
