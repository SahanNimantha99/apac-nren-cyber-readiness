# Deploying the MVP

How to put the website and portal online for the first users, at no or very low cost, using a single server and free tiers of third-party services.

> Free-tier limits and sign-up terms change often. Check each provider's current terms before relying on them.

## What you need

| Piece | What it does | MVP choice | Cost |
| --- | --- | --- | --- |
| **Server** | Runs the app (website + portal + backend), the database and HTTPS, all in Docker | Oracle Cloud *Always Free* VM, a LEARN-hosted VM, or a student-credit VM | Free |
| **Domain** | The site address | A subdomain such as `readiness.learn.ac.lk` (ask LEARN), or a cheap domain | Free – ~US$10/yr |
| **DNS** | Points the domain at the server; DNSSEC | The domain owner's DNS, or Cloudflare (free, one-click DNSSEC) | Free |
| **Email** | Sign-up, approval, round and results notifications | Brevo (≈300 emails/day free) or Resend (≈3,000/month free) | Free |
| **Backups** | Off-server copy of the database and uploads | Cloudflare R2 (10 GB free) or the cloud provider's object storage | Free |
| **Uptime monitor** | Alerts you if the site goes down | UptimeRobot or Better Stack free plan | Free |

Expected usage is small (about 30 NRENs, a few users each, mostly in yearly bursts), so every free tier above has plenty of room.

## Choosing the server

| Option | Pros | Cons |
| --- | --- | --- |
| **1. LEARN VM** (recommended if available) | Free; owned by the project lead's organisation; data stays in the region; `learn.ac.lk` is already DNSSEC-signed, so the site passes its own check; long-term owner after the fellowship | Needs LEARN's approval and a VM (2 vCPU, 2–4 GB RAM, 30 GB disk) |
| **2. Oracle Cloud Always Free** | Genuinely free indefinitely: an Arm VM with up to 4 CPUs and 24 GB RAM, 200 GB disk | A card is needed at sign-up (for verification); free Arm capacity is sometimes unavailable in busy regions (try Singapore, Mumbai or Tokyo) |
| **3. Student credits** (GitHub Student Developer Pack) | DigitalOcean / Azure credits for students with a university email | Credits expire (usually after a year); you must move or pay afterwards |
| **4. Serverless** (Vercel + Neon + R2) | No server to maintain | Needs a code change first: evidence uploads must move from local disk to object storage. Vercel's free Hobby plan is for non-commercial use |

Options 1–3 use the ready-made Docker setup in this repository, so **no code changes are needed**.

---

## Step-by-step (options 1–3: one server with Docker)

### Step 1: Create the server
- Ubuntu 22.04 or 24.04 LTS, at least 2 GB RAM (4 GB makes building faster), 30 GB disk.
- Allow inbound ports **22** (SSH), **80** and **443** (web) in the provider's firewall or security list. Nothing else.
- Use **SSH key** login (not passwords).

### Step 2: Point the domain at the server
Create a DNS **A record**: `readiness.example.org → <server public IP>` (and an **AAAA** record if the server has IPv6). Turn on **DNSSEC** for the zone.

### Step 3: Prepare the server
```bash
ssh ubuntu@<server-ip>

# updates, firewall, automatic security patches
sudo apt update && sudo apt -y upgrade
sudo apt -y install ufw fail2ban unattended-upgrades git
sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw --force enable
sudo dpkg-reconfigure -plow unattended-upgrades

# Docker
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && newgrp docker
```

### Step 4: Set up email (Brevo example)
1. Create a free account at brevo.com.
2. **Senders & domains → add your domain** and add the DNS records it shows (SPF, DKIM, and a DMARC record such as `v=DMARC1; p=quarantine; rua=mailto:you@example.org`). Wait until it shows "authenticated".
3. **SMTP & API → SMTP**: note the server (`smtp-relay.brevo.com`), port `587`, login and SMTP key.

With Resend, Mailgun or Amazon SES the steps are the same: verify the domain, then use their SMTP host, port 587, username and password.

### Step 5: Get the code and configure it
```bash
git clone <your-repo-url> apac-nren-cyber-readiness
cd apac-nren-cyber-readiness
cp .env.production.example .env.production
nano .env.production
```
Fill in:
- `DOMAIN`, `SITE_URL=https://<domain>`
- `POSTGRES_PASSWORD`: a long random password
- `SESSION_SECRET` and `ENCRYPTION_KEY`: generate each with `openssl rand -hex 32`
- `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM="APAC NREN Cyber Readiness <no-reply@<your-domain>>"`

Then `chmod 600 .env.production` so only you can read it.

**Back up `ENCRYPTION_KEY` safely** (e.g. in a password manager). Without it, nobody can sign in with their existing 2FA setup.

### Step 6: Start everything
```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.production logs -f app   # Ctrl+C to stop watching
```
Caddy obtains the HTTPS certificate automatically on first visit. Open `https://<domain>`; you should see the website.

### Step 7: Load the data and create the admin
From your own computer, copy the private files to the server:
```bash
scp "data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx" data/private/survey-coding-2026.json ubuntu@<server-ip>:~/apac-nren-cyber-readiness/data/private/
```
On the server:
```bash
C="docker compose -f docker-compose.prod.yml --env-file .env.production"
$C run --rm -e SEED_ADMIN_EMAIL=you@yourorg.org -e SEED_ADMIN_PASSWORD='<strong password>' tools npx prisma db seed
$C run --rm tools npx tsx scripts/import-survey.ts "data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx"
```
Then sign in at `https://<domain>/portal/login`, set up 2FA, and publish the 2026 results when ready.

### Step 8: Backups (nightly)
```bash
mkdir -p ~/backups
crontab -e
# add this line: database dump every night at 02:00, keep 14 days
0 2 * * * cd ~/apac-nren-cyber-readiness && docker compose -f docker-compose.prod.yml --env-file .env.production exec -T db pg_dump -U nren nren_readiness | gzip > ~/backups/db-$(date +\%F).sql.gz && find ~/backups -mtime +14 -delete
```
Copy `~/backups` and the `storage` Docker volume off the server regularly, e.g. with `rclone` to Cloudflare R2. **Test a restore once** before go-live.

### Step 9: Monitoring
Add `https://<domain>` to UptimeRobot (free) for email alerts when the site is down.

### Updating the site later
```bash
cd ~/apac-nren-cyber-readiness
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```
Database migrations run automatically when the app restarts.

---

## Go-live checklist

- [ ] HTTPS works and `http://` redirects to `https://`
- [ ] DNSSEC enabled; check with dnsviz.net
- [ ] Email domain authenticated (SPF, DKIM, DMARC); a test sign-up email arrives and is not in spam
- [ ] Real admin account with 2FA; no test accounts (`SEED_DEMO_USERS` not used)
- [ ] `.env.production` permissions 600; `ENCRYPTION_KEY` backed up separately
- [ ] Nightly backups running; one restore tested
- [ ] Uptime monitor active
- [ ] Content reviewed (About, Contact, news, tool links); APAN62 weights entered
- [ ] 2026 results published only after NREN consent choices are confirmed

## Rough monthly cost

| Setup | Cost |
| --- | --- |
| LEARN VM or Oracle Always Free + free email/DNS/backups | **US$0** |
| Small paid VM (e.g. 2 GB on Hetzner / DigitalOcean / Vultr) + free services | about US$5–12 |
| Amazon SES instead of a free email tier | about US$0.10 per 1,000 emails |
