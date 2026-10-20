# Deploying on Vercel + Supabase + Brevo (MVP)

```
Browser ──► Vercel   Next.js app: pages (frontend) + server actions/API routes (backend)
              ├──► Supabase Postgres   database
              ├──► Supabase Storage    private bucket for evidence and tool files
              └──► Brevo SMTP          notification emails
```

There is **no separate backend server**: the backend code (sign-in, assessment, review, publishing, emails) lives in the same Next.js app and runs on Vercel as serverless functions.

> Free plans change; check current limits. At the time of writing: Supabase Free = 500 MB database + 1 GB storage, and the project **pauses after 7 days of inactivity** (handled by the daily keep-alive below); Vercel Hobby is for **non-commercial** use; Brevo Free ≈ 300 emails/day.

## 1. Supabase (database + file storage)

1. Create a project at supabase.com. **Region: Southeast Asia (Singapore)**, the same region as Vercel's `sin1` in `vercel.json`. Save the database password.
2. **Connect** (top bar) → **ORMs → Prisma**. Copy the two connection strings:
   - **Transaction pooler** (port **6543**) → `DATABASE_URL`; make sure it ends with `?pgbouncer=true&connection_limit=1`
   - **Direct / session** connection (port **5432**) → `DIRECT_URL`
3. **Storage → New bucket** → name `uploads`, **Public: OFF** (private). The app serves files itself after checking permissions.
4. **Project Settings → API**: copy the **Project URL** (`SUPABASE_URL`) and the **service_role** key (`SUPABASE_SERVICE_ROLE_KEY`).
   **Keep the service_role key secret**: it bypasses all Supabase security. It is used only on the server and must never be put in a `NEXT_PUBLIC_` variable or committed.

## 2. Brevo (email)

1. Create a free account at brevo.com.
2. **Senders, domains & dedicated IPs → Domains → Add a domain** and add the DNS records it shows (Brevo code, **DKIM**, **SPF**, **DMARC**). Wait until it says *Authenticated*.
3. **SMTP & API → SMTP**: note the server `smtp-relay.brevo.com`, port `587`, your SMTP **login** and generate an **SMTP key**.

Without a verified domain, emails land in spam or are rejected.

## 3. Put the code on GitHub

Push this repository to GitHub (a private repository is fine). `.env`, `.env.production` and `data/private/` are git-ignored, so secrets and survey data are not uploaded.

## 4. Vercel

1. vercel.com → **Add New → Project** → import the GitHub repository. Framework: Next.js (detected automatically). Vercel uses the `vercel-build` script, which runs database migrations and then builds.
2. **Environment Variables** (Production):

| Name | Value |
| --- | --- |
| `DATABASE_URL` | Supabase transaction pooler URL (port 6543, `?pgbouncer=true&connection_limit=1`) |
| `DIRECT_URL` | Supabase direct URL (port 5432) |
| `SESSION_SECRET` | `openssl rand -hex 32` (or `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
| `ENCRYPTION_KEY` | another random 32-byte hex value. **Back it up**: losing it breaks everyone's 2FA |
| `SITE_URL` | `https://<your-domain>` (or the `*.vercel.app` URL at first) |
| `STORAGE_DRIVER` | `supabase` |
| `SUPABASE_URL` | from step 1.4 |
| `SUPABASE_SERVICE_ROLE_KEY` | from step 1.4 |
| `SUPABASE_BUCKET` | `uploads` |
| `MAX_UPLOAD_MB` | `4` |
| `SMTP_HOST` | `smtp-relay.brevo.com` |
| `SMTP_PORT` | `587` |
| `SMTP_SECURE` | `false` |
| `SMTP_USER` | Brevo SMTP login |
| `SMTP_PASS` | Brevo SMTP key |
| `MAIL_FROM` | `APAC NREN Cyber Readiness <no-reply@<your-domain>>` |
| `CRON_SECRET` | another random value (Vercel sends it to the keep-alive job) |

3. **Deploy**. Open the `*.vercel.app` URL; the public site should load (results stay empty until data is loaded).

## 5. Load the data (from your own computer)

The seed and survey import run on your machine, connected to Supabase over the **direct** URL:

```bash
# Git Bash, in the project folder. Use the Supabase DIRECT URL for both variables.
export DATABASE_URL="postgresql://postgres.<ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"
export DIRECT_URL="$DATABASE_URL"

SEED_ADMIN_EMAIL="you@yourorg.org" SEED_ADMIN_PASSWORD='<a strong password>' npx prisma db seed
npx tsx scripts/import-survey.ts "data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx"

unset DATABASE_URL DIRECT_URL   # back to the local database
```

Then sign in at `https://<site>/portal/login`, set up 2FA, and publish the 2026 results when ready.

## 6. Custom domain (optional)

Vercel → Project → **Settings → Domains** → add `readiness.example.org` and create the DNS record Vercel shows. HTTPS is automatic. Update `SITE_URL` and redeploy. Enable **DNSSEC** at the DNS provider.

## 7. Keep-alive and monitoring

- `vercel.json` schedules `/api/cron/keepalive` once a day; it runs one small database query so the Supabase free project is not paused. Check it under Vercel → Project → **Cron Jobs**.
- Add the site to **UptimeRobot** (free) for downtime alerts.

## 8. Backups

The Supabase free plan has **no downloadable backups**. Take your own regularly (e.g. monthly and before each round):

```bash
pg_dump "<DIRECT_URL>" --no-owner -Fc -f backup-$(date +%F).dump
```

Download the `uploads` bucket from Supabase Storage occasionally, too. Keep backups somewhere private.

## Limits to know

| Limit | Effect | What to do |
| --- | --- | --- |
| Request body ≈ 4.5 MB (Vercel) | Evidence and tool uploads are capped at 4 MB per file, and per submission | Save the draft after each large file; link large reports (GitHub, Zenodo) instead of uploading |
| Function time 10–60 s (Hobby) | Sending emails to all NREN users when a round opens or results publish happens in one request | Fine for ~30 NRENs × a few users; for hundreds of users, move to a queue |
| Supabase pause after 7 idle days | Site errors until the project is resumed | Daily keep-alive cron (included); resume from the Supabase dashboard if needed |
| Vercel Hobby = non-commercial | Suitable for a non-profit research MVP | Move to Vercel Pro or the Docker/VM setup (`docs/DEPLOY-MVP.md`) for production |

## Moving off the free tier later

The same code also runs with Docker on a VM (`docs/DEPLOY-MVP.md`): set `STORAGE_DRIVER=local` there, restore a `pg_dump` into its Postgres, and copy the bucket files into the `storage` volume.
