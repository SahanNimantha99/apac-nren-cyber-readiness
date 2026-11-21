# apac-nren-cyber-readiness

For local testing and automatic GitHub-to-Lightsail releases, see [Automatic deployment](docs/AUTOMATIC-DEPLOYMENT.md).

Website and portal for the APAC NREN Cybersecurity Readiness Benchmark (ISIF Asia Fellowship, supported by APNIC Foundation).

- **Public site** (no login): Home, About, Framework and method, Benchmark results (yearly, starting with the 2026 Benchmark), NREN scorecards with an embeddable benchmark badge, a free self-assessment, Tools and resources, News, Contact. Light and dark themes.
- **NREN portal** (login with 2FA): sign-up with admin approval, the yearly assessment with evidence, draft and submit, review by the project team, history and recommendations.
- **Admin**: sign-ups and users, NRENs, rounds, question bank, review queue, technical checks, publishing (named or anonymised), content, workbook scoring, reports and an audit log.

---

## Run it locally

You need **Node.js 20+** and **Docker Desktop**. Commands are for Git Bash.

### Every day

Open Docker Desktop first, then:

```bash
cd /c/LEARN/Cyber/apac-nren-cyber-readiness
docker compose up -d      # PostgreSQL + Mailpit
npm run dev
```

| Address | What it is |
| --- | --- |
| http://localhost:3000 | Public website |
| http://localhost:3000/portal/login | NREN portal and admin |
| http://localhost:8025 | Mailpit: every email the app sends lands here |

Stop with Ctrl+C, then `docker compose stop`.

### Test logins (local only)

All three use the password `ChangeMe!2026`. At the first sign-in, scan the QR code with an authenticator app (Google or Microsoft Authenticator) and enter the 6-digit code. Use a separate browser window, such as Incognito, for each account.

| Role | Email |
| --- | --- |
| Project admin | `admin@example.org` |
| NREN approver (LEARN) | `approver@learn.example` |
| NREN editor (LEARN) | `editor@learn.example` |

If the approver and editor accounts are missing, run `SEED_DEMO_USERS=1 npx prisma db seed`.

### First-time setup (new machine or empty database)

```bash
cp .env.example .env              # only if .env does not exist yet; the defaults work
npm install
docker compose up -d
npx prisma migrate deploy         # create the tables
SEED_DEMO_USERS=1 npx prisma db seed   # framework, 27 NRENs, technical checks, test accounts
npx tsx scripts/import-survey.ts "data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx"
npm run dev
```

To show the 2026 results on the public site, go to **Admin → Rounds & publishing → Publish 2026** in the portal.

### When a newer survey export arrives

Save it in `data/private/`, preview the import, then import it. Re-importing is safe because it replaces the 2026 baseline answers.

```bash
npx tsx scripts/import-survey.ts "data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx" --dry-run
npx tsx scripts/import-survey.ts "data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx"
```

### Show it to someone (free, from this laptop)

```bash
# Window 1: the public link (copy the https://….trycloudflare.com address it prints)
"/c/Program Files (x86)/cloudflared/cloudflared.exe" tunnel --url http://localhost:3001

# Window 2: the app. --url makes links in emails use the public address. Drop --skip after code changes.
npm run demo -- --skip --url https://<the-address>.trycloudflare.com
```

The link stays up while both windows are open, and the address changes each time you start the tunnel. Press Ctrl+C in both windows to stop. Emails go to the local Mailpit inbox; to send real emails, fill in the Gmail settings in `.env.demo` (instructions inside the file).

### Other useful commands

| Command | What it does |
| --- | --- |
| `npm run start:local` | Production mode, which is much faster than `dev` for clicking around |
| `npx prisma studio` | Browse the database |
| `npm run workbook:upgrade` | Dry-run the safe workbook upgrade; add `-- --apply` only after reviewing its private report |
| `docker compose down` | Stop the services. Add `-v` to wipe the database |

---

## Architecture

One Next.js application serves both the website and the portal: the frontend and backend are deployed together.

```
Browser ──HTTPS──► Next.js app
                     ├─ src/app/(public)      public pages (server-rendered)
                     ├─ src/app/portal        portal + admin (sign-in required)
                     ├─ src/middleware.ts     blocks signed-out access to /portal
                     └─ src/lib               scoring, sessions, crypto, email, data access
                     ├──► PostgreSQL (Prisma ORM)   all data
                     ├──► storage/ (disk volume)    evidence uploads, tool files
                     └──► SMTP (Resend)             notification emails
```

| Layer | Technology | Where |
| --- | --- | --- |
| Frontend | React 19 server components, Tailwind CSS 4, light and dark themes. Forms work without JavaScript | `src/app`, `src/components` |
| Design tokens | All colours, light and dark, in one place | `src/app/globals.css` (`:root` and `[data-theme="dark"]`) |
| Backend | Next.js 15 server actions and route handlers; no separate API server | `src/app/portal/actions`, `src/app/**/route.ts` |
| Database | PostgreSQL 16 via Prisma | `prisma/schema.prisma` |
| Email | SMTP via nodemailer; all templates in one file | `src/lib/mail.ts`, `src/lib/emails.ts` |
| Scoring | One module; final workbook formula, equal domain weights | `src/lib/scoring-core.ts` |
| Reusable UI | Form fields, notices, status pills, page headers, score charts, navigation | `src/components` |

### Emails sent

| Event | Recipient |
| --- | --- |
| New sign-up | All admins, plus a confirmation to the applicant |
| Sign-up approved or rejected | The applicant |
| Invitation or password reset | That user |
| Round opened, reminders | All NREN users (reminders go only to NRENs that have not submitted) |
| Editor finished the draft | That NREN's approvers |
| Submission | All admins |
| Approved, or returned with comments | That NREN's users |
| A year's results published | All NREN users |

---

## Security

| Area | What is in place |
| --- | --- |
| Passwords | bcrypt, cost 12. At least 12 characters with a letter and a number; at most 72 bytes (bcrypt's limit) |
| Two-factor | TOTP with an authenticator app, required for every account. Secrets are encrypted at rest with AES-256-GCM (`ENCRYPTION_KEY`) |
| Brute force | 5 failed password or 2FA attempts lock the account for 15 minutes. Sign-in does not reveal which accounts exist |
| Sessions | Signed JWT (HS256) in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production) with an 8-hour lifetime. A password reset, MFA reset, disable or role change ends all of that user's sessions |
| Reset and invite links | Random 256-bit tokens. Only their SHA-256 hash is stored. They expire after 1 hour (reset) or 7 days (invite) |
| Authorisation | Middleware blocks signed-out access to `/portal`. Every page, server action and route also checks role and status. NREN users' queries are always limited to their own NREN, and admins cannot lock themselves out |
| CSRF | Next.js server actions check the request origin, and cookies are `SameSite=Lax` |
| Confidential data | Answers and evidence are visible only to the NREN and admins. Evidence files are served only after an access check. Anonymised scorecards hide country and check details. Survey files are never committed |
| Input | Validated with zod on the server. Uploads are limited by type and size, and CSV exports are protected against formula injection |
| Headers | HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (`next.config.ts`) |
| Audit | Every sign-in, answer change, review, score, setting and export is logged with who and when |

---

## Hosting

Production target: **AWS Lightsail Ubuntu, $7/month IPv4 plan, 1 GB RAM / 2 vCPUs**. The existing Next.js + PostgreSQL + Prisma + Python architecture is retained. Read **[docs/DEPLOY.md](docs/DEPLOY.md)** for Windows image builds, data transfer, AWS/DNS, encrypted off-server backups and updates.

Only HTTPS is published. Build images on your PC using `deploy/build-release.ps1`; use `deploy/deploy.sh` on the server. Migrations are a separate maintenance step, never a container-start command. Keep the original database and encryption keys.

Project admins can grant the new **Project Viewer** role. Viewers see named approved NREN results, history and summary CSVs; they cannot edit, approve, publish, administer users or read private evidence/raw answers.

| File | Purpose |
| --- | --- |
| `Dockerfile` | Standalone app image plus separate one-off operations target |
| `docker-compose.prod.yml` | App, PostgreSQL, Python checker and Caddy; private Docker network |
| `Caddyfile` | Automatic HTTPS on TCP 443 |
| `.env.production.example` | Production configuration template |
| `deploy/` | Build, setup, migrate, backup, restore and verification scripts |
| `docs/DEPLOYMENT_TESTS.md` | Executed tests and remaining target checks |

---

## Data and confidentiality

The survey promised confidentiality, so the repository contains **public data only**.

| Data | Where | In git? |
| --- | --- | --- |
| Framework: 7 domains, 19 questions, levels | `src/lib/framework-data.ts` | yes |
| NREN directory and Phase 4 technical checks (public registries) | `prisma/data/nrens-2026.json` | yes |
| 2026 survey responses | `data/private/*.xlsx`, passed to `scripts/import-survey.ts` | **no** (git-ignored) |
| Coding for free-text "Other" answers | `data/private/survey-coding-2026.json` | **no** (git-ignored) |

How the import works (`scripts/import-survey.ts`):

- It never reads the respondent email or name columns.
- Each answer maps to a level by its exact option wording, or through the coding file for free-text answers.
- Where an NREN's respondents disagree, it uses the lower level and flags the divergence for review.
- NRENs are **anonymised by default**. Their approver can opt in to being named.

## Scoring

- **Domain level (1–5):** the mean of that domain's answered questions; "don't know" answers are left out.
- **Readiness Index (0–100):** the equal arithmetic mean of the seven domain scores (domain level × 20). Level 1 is 20/100; Level 5 is 100/100. No overall score until every domain has an answer.
- **Weights:** fixed equal domain weights from the final workbook. **Admin → Scoring settings** recalculates approved years after the workbook upgrade.

## The annual cycle

1. **Admin → Rounds**: create the year, check its questions, then **open** it. NREN users are emailed.
2. **Editor**: last year's answers are pre-filled. They update what changed, add evidence, and send it to their approver, who is emailed.
3. **Approver**: submits to the project team. Admins are emailed.
4. **Admin → Review queue**: compares the update with last year, then approves it, which recalculates the score. Or returns it with comments, and the NREN is emailed.
5. **Publish the year**: scores go public and NREN users are emailed.

## November maintenance update

See [change log](docs/AUDIT_CHANGELOG.md), [test results and limits](docs/AUDIT_TEST_REPORT.md), and [existing-server update instructions](docs/AUDIT_DEPLOYMENT.md). Project Viewer access requests are now supported. Preserve existing environment files, private data and Docker volumes.
