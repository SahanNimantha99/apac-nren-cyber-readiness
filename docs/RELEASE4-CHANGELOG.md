# Release 4 — changelog

Clean rebuild from the newly supplied working Release 3 backup. No schema migrations, dependency upgrades, new roles, permission changes, scoring formula changes or Python service changes.

- Extended the existing 2026 baseline importer for the final data-list workbook. Existing approved records are preserved; new baseline records are imported atomically with a private interpretation report. Repeated final-list imports do not duplicate or rewrite records.
- Added question- and respondent-scoped hashed coding decisions for the new free-text responses. Raw responses remain in the private workbook/report.
- Kept regional calculations unchanged. Adjusted Registry Checker comparison selection so valid, partially answered historical 2026 baselines do not disappear from comparisons; future assessment completeness rules remain unchanged.
- Removed retired fellowship wording and the preliminary analysis notice, including display of existing database-backed editorial text. Added the APNIC Foundation Viewer clarification without changing permissions.
- Fixed tool-download URL resolution against SITE_URL; handled legacy loopback URLs; rejected unsafe schemes/credentials/control characters; retained valid external links and download counts.
- Added an inline review validation adapter so expected user-input failures display in the existing form. The review transaction and authorization remain unchanged.
- Added -SkipChecker to the Windows release builder so only app and ops images are rebuilt.

## Modified files

- `deploy/build-release.ps1`
- `prisma/seed.ts`
- `scripts/import-survey.ts`
- `src/app/(public)/about/page.tsx`
- `src/app/(public)/page.tsx`
- `src/app/(public)/results/page.tsx`
- `src/app/layout.tsx`
- `src/app/portal/(app)/admin/review/[id]/page.tsx`
- `src/app/portal/(app)/admin/users/page.tsx`
- `src/app/portal/(auth)/layout.tsx`
- `src/app/portal/actions/admin.ts`
- `src/app/tools/[slug]/download/route.ts`
- `src/components/SignupAccessFields.tsx`
- `src/components/SiteFooter.tsx`
- `src/lib/emails.ts`
- `src/lib/help-content.ts`
- `src/lib/registry-comparison.ts`
- `tests/registry-comparison.test.ts`
- `tests/workbook-db.test.ts`

## Added files

- `docs/RELEASE4-DEPLOY.md`
- `next-env.d.ts`
- `scripts/survey-coding-final-2026.json`
- `src/components/ReviewForm.tsx`
- `src/lib/download-url.ts`
- `src/lib/public-copy.ts`
- `tests/browser-release4.mjs`
- `tests/download-url.test.ts`
- `tests/release4-baseline-db.test.ts`
- `docs/RELEASE4-CHANGELOG.md`
- `docs/RELEASE4-TESTS.md`

The private scoring report is delivered separately from the project folder inside the ZIP. It is not part of the public website or Docker build.
