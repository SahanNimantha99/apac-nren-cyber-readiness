# Registry Checker: automatic 2026 survey comparison

The checker remains at `/registry-checker`. It runs the same eight public-record checks and keeps aliases, manual directory review, themes and HTML/CSV/JSON/evidence downloads. Relevant survey answers now come from the original Excel workbook on the server. No survey import, database migration, score update or database reset is required.

## Apply this update on Windows

1. Extract `Registry_Checker_Automatic_Survey_Update.zip` and copy its contents into the project folder containing `package.json`. Replace matching files. It contains only changed/new source files and documentation, not a complete project.
2. Keep the confidential workbook at exactly:
   `data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx`
   The workbook is intentionally not included in the update ZIP. Do not place it in `public` or commit it to Git.
3. Use one of the two startup methods below. Restart the website as well as the checker: `next.config.ts` now uses an authenticated route handler instead of an unrestricted rewrite.

### If the checker runs in Docker and the website uses npm

Run from your project folder:

```powershell
docker compose up -d --build --force-recreate registry-checker
```

Stop the existing website terminal with Ctrl+C, then:

```powershell
npm run dev
```

The checker container mounts `data/private` read-only. Compose passes the existing `SESSION_SECRET` from `.env` to the checker as `NREN_SURVEY_SECRET`; no new secret is needed. Next.js and the checker must receive the same `SESSION_SECRET`. If the website overrides it in `.env.local`, use that same value for the checker environment. Do not share or paste the value into logs.

### If the checker runs directly with Python

Stop its existing terminal with Ctrl+C. From the project folder:

```powershell
py -m pip install -r services\registry-checker\requirements.txt
py services\registry-checker\app.py --port 8765
```

In the website terminal, stop and restart `npm run dev`. The Python service reads the signing secret from the project’s local environment files, using Next.js development precedence. There is no hard-coded project-directory depth; the Docker layout also works.

If using a production build locally, rebuild the website with `npm run build` before starting it. Do not run a Python checker and a Docker checker on port 8765 simultaneously. Open the checker through the website, not port 8765, to use signed-in comparisons.

## Access and confidentiality

- Visitors can run all eight public checks without signing in. They see “Sign in to compare survey answers”, not confidential survey text or submission status.
- Active, fully signed-in editors/approvers can compare their own NREN. The website checks the current account status, session version and NREN association on each request. Pending MFA and disabled accounts receive no private access.
- Administrators can compare every NREN. Enter its canonical NREN name, a recorded ASN, main domain and matching country code. Similar names are not silently matched.
- The website strips incoming identity headers and forwards a short-lived HMAC-signed identity to Python. The portal login cookie is not forwarded. Python validates the signature and expiry.
- Private runs and all downloads require both the originating checker session and the same currently authorised account. Logout, user changes and loss of NREN/admin access prevent retrieval.
- Only the five relevant question answers are retained for comparisons; respondent names, email/contact columns and unrelated answers are not included. Survey text never goes to external registry services.
- The raw workbook stays outside public assets and Docker images. Its contents are read only for an authorised comparison. It is not placed in evidence ZIPs. Existing `data/private` Git/Docker exclusions remain unchanged.
- As before, results are private temporary files; completed runs expire after 24 hours on a later request, and in-memory jobs disappear when the checker restarts. Download reports before restarting if needed.

## Survey processing

The supplied workbook has ten response rows from nine distinct NRENs. A notes row is excluded using the same minimum-five-answered-questions rule as the importer. LEARN has two responses. They are preserved: identical answers are compared once with a response count; different mapped answers are marked “Survey responses differ”. A missing or unmapped answer in either response is not silently discarded.

All 19 question option lists match `src/lib/framework-data.ts`. The original dry-run count of 16 unmatched answers is reproduced; six are in registry-linked questions. No coding file was supplied, and this update does not guess levels from free text or consume a maturity-level coding override as proof of a factual claim. Original relevant wording remains visible to the authorised user as “Survey answer unmapped”. No PostgreSQL records are changed.

The file is read for each new authorised run, so replacing it updates subsequent comparisons. Existing runs retain the answers used at their start. A missing/unreadable workbook, changed headers or an unresolved NREN identity produces “Survey data unavailable”, never “Survey not submitted”. The optional server setting `NREN_SURVEY_FILE` can point to another private workbook path; it cannot be set by a browser request.

## Mapping and comparison limits

| Check | Survey question | Comparison |
|---|---|---|
| RPKI coverage | 4.1 | Compare explicit no-RPKI or all-prefix-ROA claims. Higher options do not automatically imply unstated claims. |
| ROV measurement | 4.1 | Show the answer alongside APNIC measurements. “Measurement only”: this does not prove local router policy. |
| Domain DNSSEC | 4.2 | Compare signing/full-chain evidence where explicitly claimed. Resolver validation and rollover are not proven by domain checks. |
| Country DNSSEC context | None | “Not covered by survey”. Country context remains available. |
| FIRST membership | 7.1 | Coordination wording is retained. The APCERT-or-FIRST choice is not interpreted as two separate membership claims. |
| APCERT membership | 7.1 | Same combined question; retain manual directory review. |
| Trusted Introducer | 3.3 | Compare the explicitly claimed TI status. |
| eduGAIN / IdP | 5.2 | Compare the checked portion only. IdP listing/Sirtfi/ECCS do not prove every part of federation/assurance claims. |

For an authorised NREN with no response, related rows show “Survey not submitted”. Question 4 remains “Not covered by survey” regardless of participation. Blank/unmapped/conflicting answers have separate statuses. Missing or stale public evidence remains visible in findings and cannot establish a contradiction. Public checks never depend on a successful survey lookup.

Manual directory findings can still be entered and reports regenerated. These controls concern public evidence, not manual survey claims. The old survey-claim inputs have been removed and browser-supplied claims are ignored.

## Production

The existing `.env.production` needs its existing `SESSION_SECRET` (portal authentication) and `REGISTRY_CHECKER_SECRET` (checker session, at least 32 characters). Compose passes the former to the checker for identity verification and mounts `./data/private:/survey:ro`. The website gets the private checker address at runtime. The Python service has no public port in production.

```powershell
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build app registry-checker
```

Keep one checker process/replica because job state is in memory. For non-Docker hosting, set `REGISTRY_CHECKER_URL` on Next.js, and `NREN_SURVEY_SECRET` equal to the website’s `SESSION_SECRET` on Python, plus `NREN_SURVEY_FILE`, `NREN_MODE=hosted`, and `NREN_SECRET_KEY`. Use HTTPS for hosted cookies. The survey directory must be readable by the checker service account, but must not be publicly served.

## Verification after copying

1. Open `/registry-checker`: the existing theme and identifiers remain, and manual survey inputs are gone.
2. Sign in to the portal as an administrator (or the authorised NREN account), then return to the checker.
3. Use the LEARN example. Its RPKI answer should be retrieved with a count of two responses. Its coordination answers remain unmapped rather than being forced into a choice.
4. As administrator, test AARNet / AS7575 / aarnet.edu.au / AU: comparisons say “Survey not submitted”; all eight checks still run.
5. Country DNSSEC says “Not covered by survey”. Download the HTML/CSV/evidence files and check the comparison text.
6. After logout, a previous private run/download must not open. A fresh public run remains available.

## Tests

```powershell
python -m unittest discover -s services/registry-checker -v
node scripts/test-registry-proxy.mjs
npm run build
```

To include the private-workbook test in PowerShell:

```powershell
$env:NREN_TEST_SURVEY = (Resolve-Path "data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx").Path
python -m unittest discover -s services/registry-checker -v
```

The update was tested with the supplied workbook, the original 31 tests and 18 new tests (49 total), plus proxy tests for signed identity, spoof rejection, cookie filtering, outages and canonical options. Every catalogued NREN completed eight simulated-offline checks. MMREN has no ASN in the original catalogue, so that test supplies a test-only ASN; the application does not invent one. TypeScript and the production build passed. An HTTP runtime test through the production Next.js route completed all eight live LEARN checks and downloaded all five report formats. The Docker file layout and Compose mounts were checked, but Docker/Caddy execution and a full login against PostgreSQL were unavailable in this environment. Browser visual testing was also unavailable; the existing CSS, fonts and theme script are unchanged.

The source adapters are unchanged. APCERT remains manual, DNSViz can return old assessments, and some eduGAIN facts need review. The original Next.js dependency warning remains outside this focused update.
