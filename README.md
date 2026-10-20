# apac-nren-cyber-readiness

Website and portal for the APAC NREN Cybersecurity Readiness Benchmark (ISIF Asia Fellowship, supported by APNIC Foundation).

- **Public site** (no login): Home, About, Framework & method, Benchmark results (yearly, starting with the 2026 Benchmark), NREN scorecards with an embeddable benchmark badge, a free self-assessment tool, Tools & resources, News, Contact.
- **NREN portal** (login): sign-up with admin approval, yearly assessment with evidence, draft and submit, review by the project team, history and recommendations.
- **Admin**: sign-ups and users, NRENs, rounds, question bank, review queue, technical checks, publishing (named or anonymised), content, scoring weights, reports and an audit log.

---

## Run it locally

You need **Node.js 20+** and **Docker Desktop**.

```bash
# 1. Install dependencies
npm install

# 2. Start PostgreSQL and Mailpit (a test inbox for every email the app sends)
docker compose up -d

# 3. Configure: the defaults work for local development
cp .env.example .env

# 4. Create the tables and load the framework, 27 NRENs and public technical checks
npx prisma migrate deploy
npx prisma db seed                    # SEED_DEMO_USERS=1 also creates test NREN accounts

# 5. Load the confidential 2026 survey responses (file kept outside the repo)
#    Put the Google Forms export in data/private/ (git-ignored). Add --dry-run to preview.
npx tsx scripts/import-survey.ts "data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx"

# 6. Start the app
npm run dev
```

| Address | What it is |
| --- | --- |
| http://localhost:3000 | Public website |
| http://localhost:3000/portal/login | Portal. Admin: `admin@example.org` / `ChangeMe!2026`; set up 2FA with an authenticator app at first sign-in |
| http://localhost:8025 | Mailpit inbox: every email the app sends lands here |

Then in the portal go to **Admin → Rounds & publishing → Publish 2026 benchmark** to show the results on the public site.

Useful commands:

- `npm run build && npm start`: production mode.
- `npx prisma studio`: browse the database.
- `npx tsx scripts/sync-questions.ts 2026 2027`: copy question wording from `framework-data.ts` into the question bank. This overwrites admin edits for those years.
- `docker compose down`: stop the services. Add `-v` to wipe the database.

Re-running the import is safe: it replaces the 2026 baseline answers, so use it whenever a newer survey export arrives.

---

## Architecture

```
Browser ──HTTPS──► Next.js app (one deployable: website + portal + server actions)
                     │  ├─ src/app/(public)      public pages (server-rendered)
                     │  ├─ src/app/portal        portal + admin (auth required)
                     │  ├─ src/middleware.ts     blocks signed-out access to /portal
                     │  └─ src/lib               scoring, sessions, crypto, email, data access
                     ├──► PostgreSQL (Prisma ORM)   all data
                     ├──► storage/ (disk volume)    evidence uploads, tool files
                     └──► SMTP provider             notification emails
```

| Layer | Technology | Where |
| --- | --- | --- |
| Frontend | React 19 server components, Tailwind CSS 4; forms work without JavaScript | `src/app`, `src/components` |
| Backend | Next.js 15 server actions and route handlers (no separate API server) | `src/app/portal/actions`, `src/app/**/route.ts` |
| Database | PostgreSQL 16 via Prisma | `prisma/schema.prisma` |
| Email | SMTP via nodemailer; all templates in one file | `src/lib/mail.ts`, `src/lib/emails.ts` |
| Scoring | One module; weights and aggregation are admin settings | `src/lib/scoring-core.ts` |
| Reusable UI | Form fields, status pills, notices, page header, score charts | `src/components/ui.tsx`, `src/components/scores.tsx` |

### Emails sent

| Event | Recipient |
| --- | --- |
| New sign-up | All admins, plus a confirmation to the applicant |
| Sign-up approved or rejected | The applicant |
| Invitation or password reset | That user |
| Round opened, reminders | All NREN users (reminders go only to NRENs that have not submitted) |
| Editor finished the draft | That NREN's approvers |
| Submission | All admins |
| Approved or returned with comments | That NREN's users |
| A year's results published | All NREN users |

---

## Security

| Area | What is in place |
| --- | --- |
| Passwords | bcrypt, cost 12; at least 12 characters with a letter and a number, at most 72 characters (bcrypt's limit) |
| Two-factor | TOTP is mandatory for every account. Secrets are encrypted at rest with AES-256-GCM (`ENCRYPTION_KEY`) |
| Brute force | 5 failed password or 2FA attempts lock the account for 15 minutes. Login does not reveal which accounts exist |
| Sessions | Signed JWT (HS256) in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production); 8-hour lifetime. Password reset, MFA reset, disable and role change revoke all sessions (`sessionVersion`) |
| Reset and invite links | Random 256-bit tokens. Only their SHA-256 hash is stored; they expire after 1 hour (reset) or 7 days (invite) |
| Authorisation | Middleware blocks signed-out access to `/portal`. Every page, server action and route also checks role and status. NREN users' queries are always scoped to their own NREN; admins cannot lock themselves out |
| CSRF | Next.js server actions check the request origin, and cookies are `SameSite=Lax` |
| Confidential data | Answers and evidence are visible only to the NREN and admins. Evidence files live outside the web root and are served only after an access check. Anonymised scorecards hide country and check details. Survey files are never committed |
| Input | Validated with zod on the server; uploads are restricted by type and size; CSV exports are protected against formula injection |
| Headers | HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (`next.config.ts`) |
| Audit | Every sign-in, answer change, review, score, setting and export is logged with who and when |

---

## Hosting

**Step-by-step deployment guides:**
- [docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md): Vercel + Supabase + Brevo (serverless MVP, free tiers)
- [docs/DEPLOY-MVP.md](docs/DEPLOY-MVP.md): a single server with Docker (LEARN VM, Oracle Always Free, or any VPS)

### What production needs

| Component | Requirement | Options |
| --- | --- | --- |
| **App** (website + portal, frontend and backend together) | Node.js 20+ server, about 1 GB RAM | A VM/VPS with Docker (recommended), or a managed Node host |
| **Database** | PostgreSQL 14+ | Container on the same VM, or managed: Supabase, Neon, AWS RDS, DigitalOcean |
| **File storage** | A persistent disk for `storage/` (evidence, tool files), backed up | Docker volume on the VM |
| **Email** | An SMTP account and a sending domain with **SPF, DKIM and DMARC** records | Amazon SES (very low cost), Brevo or Mailgun (free tiers), Postmark, or the host organisation's mail server |
| **Domain and HTTPS** | A domain or subdomain, TLS certificate, DNSSEC on the zone | Caddy (included) gets Let's Encrypt certificates automatically |
| **Backups** | Nightly `pg_dump` and a copy of the `storage` volume, kept off the server | Cron + object storage |

### Recommended: one small VM with Docker

This suits the project best: low cost, the data stays in one place under the owning organisation (e.g. LEARN, APNIC Foundation or APAN), and file uploads work as they are. A 2 vCPU / 2–4 GB VM costs about US$10–25 a month.

```bash
# on the server (Ubuntu with Docker installed)
git clone <repo> && cd apac-nren-cyber-readiness
cp .env.production.example .env.production   # fill in domain, secrets, SMTP
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build

# first time only: load the framework and NRENs, then the survey
# (copy the responses .xlsx and survey-coding-2026.json into data/private/ on the server first)
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm tools npx prisma db seed
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm tools \
  npx tsx scripts/import-survey.ts "data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx"
```

Database migrations run automatically every time the app container starts.

### Alternative: serverless (Vercel + Supabase/Neon)

Possible, but evidence uploads would first need to move from local disk to object storage (Supabase Storage, S3 or Cloudflare R2), because serverless functions have no persistent disk. Choose this only if the owning organisation prefers managed services.

### Go-live checklist

- [ ] Strong unique `SESSION_SECRET`, `ENCRYPTION_KEY` and database password
- [ ] Admin account created with a real email (`SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`), password changed, 2FA set up
- [ ] SMTP working and the sending domain authenticated (SPF, DKIM, DMARC), tested with a sign-up
- [ ] DNSSEC enabled on the domain (the site should pass the project's own checks)
- [ ] Backups scheduled and a restore tested
- [ ] Final content: pages, news, tool links, the `inferred` survey options confirmed, APAN62 weights entered
- [ ] 2026 results published only after consent choices are confirmed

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
- **Readiness Index (0–100):** the weighted **geometric** mean of the 7 domains, min-max normalised (OECD/JRC; Literature Review §2.7).
- **Weights:** equal until the APAN62 weights are entered in **Admin → Scoring settings**. "Recalculate" re-scores all years.

## The annual cycle

1. **Admin → Rounds**: create the year, check its questions, then **open** it (NREN users are emailed).
2. **Editor**: last year's answers are pre-filled. They update what changed, add evidence, and send it to their approver (the approver is emailed).
3. **Approver**: submits (admins are emailed).
4. **Admin → Review queue**: compares the update with last year, then approves (the score is recalculated) or returns it with comments (the NREN is emailed).
5. **Publish the year**: scores go public and NREN users are emailed.
