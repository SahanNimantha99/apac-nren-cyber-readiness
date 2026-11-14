# Maintenance changes — 14 November 2026

Source: `apac-nren-cyber-readiness-toolkit(4).zip`. This release preserves Next.js, PostgreSQL/Prisma, the Python checker, Caddy, Lightsail deployment and the workbook scoring formula. No Prisma schema changes or migrations were added. No production data or secrets were accessed or altered.

## Requested improvements

### Latest approved annual Registry Checker comparison

Previously Python read only the private 2026 Excel workbook and labels were hard-coded to 2026. Next.js now reads the selected NREN's approved submissions newest-first. The selected submission must have valid answers for every question in its own year's saved question bank. Pending, returned, rejected, draft and incomplete records are skipped. There is no current-calendar-year assumption.

A single year's answers supply each run. The complete level/label mapping and question wording must match the verified checker rules. Changed or missing mappings display “Not covered by survey (question mapping unavailable)” instead of guessing or borrowing answers from a different year. Source year is included in the UI and HTML/CSV/JSON reports.

If no eligible approved record exists, the original private 2026 Excel file remains the fallback. An approved imported 2026 submission takes precedence over Excel. Existing import coding is used as recorded; nothing is reimported or rescored. Raw Excel fallback preserves duplicate/conflicting/free-text handling. Missing source files and database failures say “Survey data unavailable”, not “Survey not submitted”. All eight public checks continue independently.

The proxy strips client-supplied comparison claims, signs a short-lived snapshot bound to user and NREN, and Python validates it. Only relevant answers are sent internally; Python has no PostgreSQL connection. Public users receive no confidential answers. Admins can compare all NRENs; Editors/Approvers only their own. Viewer raw-survey access remains denied. Downloads still require the originating checker session and current authorized account.

Files: `src/lib/registry-comparison.ts`; registry proxy route; checker `survey.py`, `app.py`, `registry_checker.py`, `survey-catalog.json`, template and scripts; `docker-compose.prod.yml`.

Verification: selection unit tests, all 27 identities, signed proxy and Python tests, real Next.js/PostgreSQL/Python integration, report downloads and authorization. Registry upstream responses are simulated in integration tests; this does not certify live third-party availability.

### Project Viewer access requests

Previously the signup schema/form accepted only Editor and Approver; admin approval also required an NREN and reduced the role to Editor/Approver. A Viewer could only be created directly by an administrator.

The public request form now offers Project Viewer. It asks for an organisation and reason instead of forcing an NREN selection. Server validation accepts only the three requestable roles, requires Viewer details and ignores any supplied NREN link for a Viewer. Every request creates a PENDING user. Public requests cannot grant ADMIN or activate an account.

The admin queue shows the organisation and requested role. Approving a Viewer atomically activates that pending account with role VIEWER and no NREN link; it does not create a new NREN. Approval notifications, request acknowledgement, confirmation page and relevant help text reflect this. Existing password and 2FA requirements remain. Aggregate named results/history/exports remain read-only; administration, assessment editing, raw evidence and private checker answers remain restricted.

Files: `SignupAccessFields.tsx`, signup and confirmation pages, auth/admin actions, admin users page, `emails.ts`, `help-content.ts`.

Verification: browser request/approval test checks forged ADMIN rejection, pending login denial, no NREN creation/link, admin approval and MFA-stage isolation; existing Viewer permission and real TOTP tests cover the signed-in role.

## Confirmed bug fixes

### Theme restoration and icons

Root cause: checker used a two-state toggle and fixed moon icon; React only read the saved preference at mount. Browser-history restoration could leave stale state.

Fix: both use light → dark → system, the same storage key, before-paint initialization, `pageshow` and storage synchronization, system-preference changes and accurate icons/accessibility labels. Removed duplicate checker toggle handling.

Files: `src/lib/theme.ts`, `ThemeToggle.tsx`, checker `theme.js`/`app.js`.

Verification: light/dark/system, refresh, Back/Forward, cross-tab and browser error assertions.

### Header and tablet overflow

Root cause: checker header height, logo paths, subtitle size, spacing and account links differed. Full desktop navigation overflowed at tablet width.

Fix: checker uses equivalent logo geometry, 64px header, typography, navigation/account links, underline and scroll behavior. Both headers use the existing mobile menu below 1280px. Desktop website content, branding and design remain intact.

Files: `SiteHeader.tsx`, checker template, CSS and JavaScript.

Verification: browser widths 390/768/1024/1440, navigation equality and visual inspection.

### Atomic assessment saves

Root cause: individual answer writes preceded status changes; a failure or concurrent submit/review could leave partial updates. Cleared draft answers were ignored and reappeared.

Fix: validate first, then conditionally claim the editable submission by status/version and save answers/deletions/status in one transaction. Stale concurrent writes return a reload/retry message. Unknown action intents are rejected. Uploads are prepared before database changes; failed transactions may leave an unreferenced file, but cannot leave partially updated answers.

File: `portal/actions/assessment.ts`.

Verification: workflow browser test and database failure injection, draft deletion and locked-write assertions.

### Round reopening and complete approvals

Root cause: reopening did not close another open round; portal selection could choose the wrong one. Approval scoring only required domain coverage even though annual submissions require all 19 answers.

Fix: reopen closes other open rounds atomically. Approval/recalculation requires all 19 valid workbook answers. Public provisional self-assessment scoring and all numerical scoring rules are unchanged.

File: `portal/actions/admin.ts`.

Verification: one-open-round and incomplete-approval rollback tests. The uploaded source already included the review-queue fix; baseline and annual pending submissions were tested without rewriting the queue.

### Authentication concurrency

Root cause: simultaneous failures could overwrite counters; MFA setup could race to replace an enrollment secret; simultaneous password resets could reuse a token; reset-email requests had no per-account cooldown.

Fix: atomic failure increments and conditional expired-lock reset; conditional first MFA-secret creation followed by reading the stored value; single-use conditional password reset; one-minute per-account reset-email cooldown with a conditional claim. Encryption format, keys and registered MFA secrets are preserved.

File: `portal/actions/auth.ts`.

Verification: real password/TOTP browser flow plus database concurrency tests for lock counting, enrollment, reset cooldown/token reuse and preservation of the encrypted MFA secret.

### Protect project-wide Viewer accounts from NREN team changes

Root cause: an Approver could enable/disable a Viewer that retained an NREN link from an earlier role, because only ADMIN was excluded.

Fix: team status changes only target Editor/Approver accounts in that NREN. Viewer/Admin management remains admin-only.

File: `portal/actions/nren.ts`. Verified by a database action test and existing Viewer authorization browser tests.

### Mail logs, dependencies and build contexts

Production previously logged whole email bodies and returned success when SMTP was absent. It now returns failure with a configuration-only message. Development mail behavior is unchanged. Existing callers may still show success after a delivery failure; see the limitations report.

PostCSS is pinned to compatible version 8.5.32 through an override to remove its reported advisory chain without a Next.js major upgrade. Other dependency advisories are disclosed in the test report. Python caches, private artifacts and regression fixtures are excluded from Docker contexts; no synthetic test data is seeded into production.

Files: `src/lib/mail.ts`, `package.json`, `package-lock.json`, root and checker `.dockerignore`.

## Question-bank findings

The admin UI edits help text only. It cannot add/remove scored questions or change wording/options. Existing workbook guards intentionally reject incompatible banks. The checker now handles incompatible future mappings explicitly; this release does not implement questionnaire redesign.

`ensureQuestions` creates missing canonical questions when opening a round and leaves existing question rows unchanged. Domain metadata is shared across years. `scripts/sync-questions.ts` is already disabled. `workbook:upgrade --apply` can modify historical questions/answers/scores after its checks; import and seed scripts also write data. None of these is an update/deployment step. Do not run them against production to deploy this release.

A future questionnaire change requires a reviewed versioned bank, scoring compatibility and explicit checker mappings. No historical definitions, evidence, scores, consent, audit history or original 2026 answers are rewritten by these fixes.

See `AUDIT_TEST_REPORT.md` for execution results and limitations, `AUDIT_CHANGED_FILES.txt` for the exact file list and `AUDIT_DEPLOYMENT.md` for safe copy-over and rollout.
