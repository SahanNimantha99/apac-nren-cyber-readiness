# Online Registry Checker integration

1 November 2026 · version 1.0.0

The checker is now served at `/registry-checker` on the project website. The browser form and API are provided by the Python service under `services/registry-checker`. Next.js forwards requests to this private service. Visitors do not install or download Python. The existing Tools redirect/counting route is retained.

The page supports network identifiers, multiple team aliases, optional factual survey claims, eight public-record checks, manual directory review, and detailed HTML/CSV/JSON/evidence downloads. The interface and reports have no draft labels. Source failures and stale evidence remain visible because they affect interpretation.

## Add this to your existing Windows checkout

Back up your project or commit local changes first. Apply the supplied integration files to your existing project. Do not replace your `.env`, database or `storage` directory. No database schema migration is required for the checker.

In a terminal at `C:\Users\hasin\Downloads\apac-nren-cyber-readiness`:

```powershell
py -m pip install -r services\registry-checker\requirements.txt
py services\registry-checker\app.py --port 8765
```

Keep that terminal open. The default development mode is for local HTTP testing. In a second terminal at the same project folder, start the website as usual with `npm run dev`. If it was already running, restart it after applying `next.config.ts`. Then open `http://localhost:3000/registry-checker` (use your actual website port if different).

Alternatively, `docker compose up -d registry-checker` starts the Python service from the updated development Compose file, exposing it only on 127.0.0.1:8765. The existing website still runs with `npm run dev`.

## Tools entry

Using the admin page, edit the existing Public Registry Checker entry:

- Category: online
- URL: /registry-checker
- Format: Web tool
- Version: 1.0.0
- Published: enabled
- Purpose: Check eight public security records, search team aliases, review findings and download a detailed report. Public lookups only; no system scans.

Or run `npm run checker:register` against your existing database. This upserts only the `public-registry-checker` tool entry, retaining its existing ID and click count. It changes that entry's text, category, link, version and publication settings. It does not alter scores, users or survey data. Do not run database reset or the full seed just to add this tool. New full installations get the same checker link from the updated seed.

## Production deployment

The supplied Docker Compose production setup adds `registry-checker` as a private service with its own result volume. No public checker port is published. Next.js is built with the internal service address `http://registry-checker:8765`. Caddy continues to route HTTPS to Next.js.

Set REGISTRY_CHECKER_SECRET in `.env.production` to a separately generated random secret of at least 32 characters. For example, generate one locally with `py -c "import secrets; print(secrets.token_hex(32))"`. Do not commit the secret. The checker uses its own `nren_checker_session` cookie, restricted to `/registry-checker`; production cookies require HTTPS.

Rebuild/deploy using the project's existing procedure. If you use a different checker address, pass REGISTRY_CHECKER_URL as a Docker build argument; Next.js rewrites are fixed at build time. For non-Docker deployment, set REGISTRY_CHECKER_URL before building Next.js and run the Python service separately with NREN_MODE=hosted and NREN_SECRET_KEY set.

Use one checker process/replica. Job state lives in memory, while results live in its private data directory. Runs are isolated by browser session and expire on server restart. Completed runs older than 24 hours are cleaned up on the next request; this is not permanent storage. There are two check workers, at most eight active/queued jobs, one active job per session, and a ten-minute lookup budget checked between requests. Hosting should apply per-IP request quotas before public exposure; browser sessions alone do not prevent repeated new sessions. No project-login integration has been added.

## Scoring

The site's existing scoring code is unchanged. Its default is a weighted geometric mean of 1–5 domain levels, followed by `(mean - 1) / 4 * 100`. This aggregates the levels before normalisation, so one level-1 domain does not zero every score. The database's `scoring` setting can override the default weights/aggregation. Those deployed database settings are not part of the uploaded source ZIP.

Registry checks record evidence and comparisons with entered factual claims. They do not write to benchmark scores or automatically verify survey answers in the portal. Existing scoring edge cases, including the empty-domain fallback, have not been altered in this integration.

## Validation and limits

31 Python tests passed, including the mounted page path, assets, session cookie, job execution and report download flow. The backend continues to use the previously tested source adapters. JavaScript syntax checks passed. The Next.js production build and TypeScript checks passed; the built route manifest contains both checker proxy routes.

Production Docker/Caddy execution and an interactive browser run against the complete website were not performed here. The earlier managed preview could not run the Python service runtime. Test the new route on your working local installation before deploying.

DNSViz can return old stored assessments; these remain marked insufficient for current conclusions. APCERT is a manual directory step, and some eduGAIN fields require review. Multiple aliases apply to FIRST/TI candidate matching and are displayed for manual searches. These limitations are retained rather than hidden by the removal of draft labels.

## Existing resources

This integration retires the checker's offline download flow. It does not delete the existing workbook, guides or other Tools entries. The earlier standalone checker archives are not used by this website.

Dependency note: the uploaded project retains its original Next.js 15.5.4 dependency. npm reported a known vulnerability during installation. Review and update that inherited dependency before a public deployment; this checker integration does not upgrade the website framework.
