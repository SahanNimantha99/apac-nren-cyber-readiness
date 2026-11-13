# Lightsail release changelog

Based on the uploaded toolkit(3) project. This is a complete source package; no previous update needs to be applied.

## Project Viewer

- Added an admin-granted `VIEWER` role using the existing string role field; no destructive schema change or data conversion.
- Added named, approved NREN results, domain scores, year comparisons, technical-check summaries and summary CSV export. Public consent/anonymity is unchanged.
- Added Viewer navigation/help and admin role selection. Existing password and mandatory 2FA flows are reused.
- Explicitly denied private evidence and raw assessment-history exports to Viewers, including a Viewer account that still has an old NREN link.
- Existing server-action role guards continue to protect editing, approvals, publication, settings and user management. Browser tests check a forged admin role-change action as well as route access.

## Production deployment

- Replaced the old production Compose instructions with the original four-service architecture on Lightsail: Next.js, PostgreSQL, Python and Caddy.
- Split the lightweight standalone app image from the one-off administration image. Builds run on a PC/CI. App restarts do not run migrations.
- Added persistent database, upload, checker and Caddy volumes, health checks, container restart policies and bounded Docker logs.
- Exposed TCP 443 only; Caddy uses automatic TLS-ALPN certificates. Database, Python, Next.js and Mailpit are not publicly exposed.
- Added 1 GB starting memory budgets, a limited Prisma connection pool, smaller PostgreSQL settings, one Python job worker/four HTTP threads in production and host swap setup. The default local checker concurrency remains unchanged.
- Added interactive production configuration that refuses to overwrite keys, an empty-target database importer and an explicit `prisma migrate deploy` maintenance step.
- Added encrypted off-server backup scripts, a daily systemd timer, checksum verification and empty-target disaster recovery. Database and original encryption keys travel together in the encrypted backup.
- Added Windows/Linux image build scripts, a local-data export script, a server deployment script and a beginner AWS/DNS guide.
- Added a minimal database-backed health endpoint and a production seed guard against accidental default credentials/demo users. Seeding remains an explicit empty-installation action.

## Preserved

Original UI theme and layouts, workbook-aligned scoring and questions, all 27 NRENs, existing survey import policy, passwords and MFA encryption format, editor/approver/admin workflows, review queue behaviour, eight Python Registry Checker functions, manual reviews and reports.

No GitHub Pages, Render, Supabase, JSON database replacement, Cloudflare or serverless migration is included. Existing development Docker Compose remains separate from the production setup.

See DEPLOYMENT_TESTS.md for the exact tests run and the target checks still required.
