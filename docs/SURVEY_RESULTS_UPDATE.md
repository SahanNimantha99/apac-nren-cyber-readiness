# 2026 survey results update

This update uses the original 10 responses from 9 NRENs. It does not create survey scores for the other 18 NRENs.

## What changed

- Added question-specific coding for the 13 free-text answers in the supplied Excel export. The assigned levels follow the final workbook as closely as the answers support. These are coding judgments, not independently verified claims. Each assignment's reason is saved with the imported answer.
- For LEARN, selected the highest reported level separately for each question. The differing answers remain documented. The three previously conflicting selections are 3.2 = level 3, 6.3 = level 3 and 7.1 = level 2.
- Kept the final workbook calculation: average the answered questions within each domain, then average the seven domain scores and multiply by 20. No bonus points for technical verification. No zero scores for missing surveys.
- Results now include nonrespondents with “Survey not submitted”. Submitted but unpublished assessments show “Survey submitted; results not published”. The regional average includes published scores only.
- A nonrespondent's scorecard displays the message without inventing a maturity level. Requesting an unpublished or unavailable year no longer substitutes another year's score.
- Kept existing consent controls: named NRENs remain named, anonymous NRENs remain anonymous, and hidden NRENs remain hidden. Anonymous rows are sorted by their public label, not their underlying name.
- Unknown answers or unmatched NRENs block the import. The import is transactional and refuses to overwrite published scores or portal-reviewed assessments. Repeating an unpublished baseline import updates the existing records without creating duplicates.
- No database schema, dependency, theme, Registry Checker check or reporting-format changes.

## Copy and run — Windows Command Prompt

1. Stop the website with Ctrl+C. Keep Docker's database running.
2. Copy the contents of `copy-over` from the update ZIP into the existing project folder, merging folders and replacing the matching files. Do not replace the whole project directory.
3. Keep the original Excel file at:
   `data\private\APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx`
4. From the project folder, back up the database. Use a new filename if this backup already exists:

```bat
docker compose up -d db
if not exist data\private mkdir data\private
docker compose exec -T db pg_dump -U nren --clean --if-exists nren_readiness > data\private\before-survey-results-import.sql
```

Check that the backup command succeeded and the backup file is not empty. Keep it private.

5. Run the unit checks and dry run:

```bat
npm run test:workbook
node --import tsx --test tests/survey-import.test.ts
npm run import:survey -- "data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx" --dry-run
```

The supplied export should report **9 NRENs from 10 responses**, with no unmatched answers or incomplete domains. A dry run writes nothing.

The importer also supports a private override file at `data/private/survey-coding-2026.json`. If you have an old one, inspect it before importing: its explicit scores take precedence over the new built-in decisions. The update ZIP does not require an override file.

6. Apply the import:

```bat
npm run import:survey -- "data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx"
npm run build
npm run dev
```

For a local production build use `npm start` instead of `npm run dev`. If the website itself runs in Docker, rebuild and restart its website service using your existing deployment procedure. The database and Registry Checker containers do not need a rebuild for this patch.

The import must finish successfully before proceeding. If it refuses to overwrite existing data, keep those records and inspect the named conflict; do not reset the database or delete assessments just to bypass the check. If the workbook bank is reported as outdated, finish the previously supplied workbook upgrade first.

7. In **Admin → Rounds & publishing**, publish the 2026 round when ready. If 2026 was already published, newly imported scores follow its existing publication setting. The existing Publish action sends the normal results notification if email is configured.
8. Check `/results?year=2026`: 9 scored NRENs and 18 nonrespondents, subject to existing hidden/anonymous consent settings. Open a scorecard and a nonrespondent entry. Existing unrelated test records in your own database can change these counts; this import does not delete them.

## Private files and deployment

The ZIP's `private-review/free-text-scoring.json` contains the original free-text answers, assigned levels and reasons for your review. Keep it outside the Git repository, or place it in the already ignored `data/private` folder. Do not publish the ZIP itself as a website download.

The tracked coding file contains question-specific hashes, levels and explanations; it contains no respondent names, email addresses or original answer text. The website reads imported scores from PostgreSQL. It does not serve the Excel file or the private coding review. Keep `data/private` out of Git and public downloads.

On the hosted server, import the private Excel into its database once, or restore the intended database backup. A Git push alone does not transfer private files or database records. The Registry Checker still needs its existing private Excel mount for its separate survey comparison. Its original duplicate-response evidence is retained; choosing a baseline score does not rewrite what respondents submitted.

## Validation

See `SURVEY_RESULTS_TESTS.md` for the checks run on this patch. The optional database/browser tests are for a disposable database named `nren_workbook_test`; never run them against the application database. The ordinary unit commands above are safe to run in the project.
