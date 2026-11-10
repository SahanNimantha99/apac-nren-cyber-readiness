# Validation — 2026 survey update

Tested against the supplied project and original private Excel export, using an isolated PostgreSQL database and the production Next.js build. No user database was changed.

| Check | Result |
| --- | --- |
| Workbook unit tests | 12 passed: question wording/order, all 95 options, scoring, blanks, historical mapping and annual recalculation |
| Survey policy unit tests | 3 passed: 13 coding entries, LEARN selection and participation messages |
| Existing PostgreSQL integration suite | Passed: upgrade, rollback, import and scoring checks |
| Original-survey PostgreSQL integration suite | Passed: 10 responses → 9 NRENs → 171 answers, with 18 unscored NRENs |
| Import safety | Dry run wrote nothing; unpublished reimport made no duplicate assessments; unknown answers, published scores and portal-reviewed records blocked the whole import |
| Results browser checks | Passed: 27 NRENs, 9 scores, 18 missing-survey messages, average, country filter, scorecards and unavailable years |
| Privacy browser checks | Passed: anonymous names stay anonymous; hidden NRENs are excluded; submitted but unpublished results have a separate message |
| Existing assessment browser workflow | Passed: self-assessment, review queue, evidence requirements, return/resubmit, review corrections, approval, annual score history, CSV and access controls |
| Layout | Desktop and mobile screenshots inspected; mobile table scroll stays inside the page |
| Registry Checker | All 50 tests passed, including its original private-workbook fixture |
| Production build | Passed with Next.js 15.5.29, including TypeScript validation |

The browser tests used a local production server. The PostgreSQL tests used a disposable database named `nren_workbook_test`. The new importer used the actual supplied survey, not invented replacement responses.

This validates the supplied source and data in the test environment. The patch has not been installed on your Windows PC or hosting server. Docker deployment and live third-party registry availability were not exercised. Follow the copy-over guide, import into your own database, and check the results before pushing/deploying.

## Files in the copy-over folder

- `scripts/import-survey.ts` — resolved free-text coding, LEARN selection, answer notes and transactional import protections.
- `src/lib/survey-coding-2026.json` — the 13 question-specific coding decisions, without original answer text.
- `src/lib/survey-import-policy.ts` — coding lookup, duplicate-answer selection and participation messages.
- `src/lib/public-data.ts` — consent-aware participation data.
- `src/app/(public)/results/page.tsx` — nonrespondents in the results table; published-score-only average.
- `src/app/(public)/results/[slug]/page.tsx` — missing/unpublished scorecard messages and correct year handling.
- `tests/survey-import.test.ts` — safe unit tests.
- `tests/survey-import-db.test.ts` — opt-in disposable-database tests using `SURVEY_TEST_FILE`.
- `tests/browser-survey.mjs` — local browser checks after the disposable survey import test.
- `docs/SURVEY_RESULTS_UPDATE.md` — change details and Windows copy/import instructions.
- `docs/SURVEY_RESULTS_TESTS.md` — this test report and file list.

The ZIP also includes a separate private scoring review. It is not part of the tracked application files.
