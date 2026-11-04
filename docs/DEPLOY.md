# Deploying the MVP: one DigitalOcean droplet + Resend

Everything runs on a single small server with Docker:

```
Browser ──HTTPS──► Caddy (automatic Let's Encrypt certificate)
                     └──► app container: Next.js website + portal (frontend and backend together)
                            ├──► db container: PostgreSQL 16   (later: DigitalOcean Managed PostgreSQL)
                            ├──► storage volume: evidence uploads and tool files
                            └──► Resend (SMTP): notification emails
```

| Item | Choice | Cost |
| --- | --- | --- |
| Server | DigitalOcean Basic droplet, 1 GB RAM, Singapore | about US$6 a month |
| Database | PostgreSQL in Docker on the droplet | included |
| Email | Resend free plan: 3,000 emails a month, 100 a day | free |
| HTTPS | Caddy with Let's Encrypt | free |
| Domain | Optional at first (an `sslip.io` name works); later about US$10–15 a year | optional |
| Later | DigitalOcean Managed PostgreSQL (daily backups, failover) | about US$15 a month |

Prices change, so check them on the providers' sites before you start.

---

## 1. Create the droplet

1. In DigitalOcean, open **Create → Droplets**.
2. Choose these settings:
   - **Region:** Singapore (SGP1), close to most APAC NRENs.
   - **Image:** Ubuntu 24.04 LTS.
   - **Size:** Basic, Regular, the 1 GB RAM / 1 vCPU plan.
   - **Authentication:** SSH key. Add your public key; don't use a password.
   - **Backups:** optional weekly backups, about 20% of the droplet price.
3. Create it, and note its **IPv4 address**. This guide calls it `203.0.113.10`.

## 2. Prepare the server

Connect from Git Bash on your PC:

```bash
ssh root@203.0.113.10
```

Then run, on the server:

```bash
# Updates, and a firewall that allows only SSH and web traffic
apt update && apt -y upgrade
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable

# 2 GB of swap, so the app can be built on a 1 GB droplet
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

# Docker (official install script)
curl -fsSL https://get.docker.com | sh

# A normal user to run the app
adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy
mkdir -p /home/deploy/.ssh && cp ~/.ssh/authorized_keys /home/deploy/.ssh/ && chown -R deploy:deploy /home/deploy/.ssh
```

From now on, sign in as `ssh deploy@203.0.113.10`.

## 3. Get the code

The repository is private, so create a read-only **deploy key**:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N ""
cat ~/.ssh/github_deploy.pub
```

1. In GitHub, open the repository's **Settings → Deploy keys → Add deploy key**.
2. Paste the key. Leave write access off.
3. Clone the repository:

```bash
printf 'Host github.com\n  IdentityFile ~/.ssh/github_deploy\n' >> ~/.ssh/config
git clone git@github.com:SahanNimantha99/apac-nren-cyber-readiness.git
cd apac-nren-cyber-readiness
```

## 4. Set up email (Resend)

1. Sign up at resend.com.
2. Open **API Keys → Create API key**. Use the **Sending access** permission and copy the key, which starts with `re_`.
3. Open **Domains → Add domain** and add the DNS records Resend shows: SPF, DKIM and the return-path MX. Then add a DMARC record such as `v=DMARC1; p=none;`. Wait until Resend shows the domain as **Verified**.

Until you verify a domain, Resend sends only to your own account email. That's enough to test the setup, but not to email NREN users.

## 5. Configure

```bash
cp .env.production.example .env.production
openssl rand -hex 32   # run twice: once for SESSION_SECRET, once for ENCRYPTION_KEY
nano .env.production
```

| Setting | Value |
| --- | --- |
| `DOMAIN` | Your domain, or `203-0-113-10.sslip.io` (your IP with dashes) until you have one |
| `SITE_URL` | `https://` followed by the same name |
| `POSTGRES_PASSWORD` | A long random password. Use the same password inside `DATABASE_URL` |
| `SESSION_SECRET`, `ENCRYPTION_KEY` | The two values from `openssl rand -hex 32` |
| `SMTP_PASS` | Your Resend API key |
| `MAIL_FROM` | An address on your Resend-verified domain, for example `no-reply@readiness.example.org` |

**Save `ENCRYPTION_KEY` in a password manager.** If it's lost, every user must set up 2FA again.

## 6. Start

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml --env-file .env.production logs -f app   # Ctrl+C to stop watching
```

The first build takes about 5–10 minutes. Database migrations run automatically each time the app starts. Open `https://<DOMAIN>`, and Caddy gets the certificate on the first visit.

## 7. Load the data (first time only)

**Copy the confidential survey files** from your PC. Run this in Git Bash, from the project folder:

```bash
scp -r data/private deploy@203.0.113.10:~/apac-nren-cyber-readiness/data/
```

**Load the framework, the 27 NRENs and the technical checks, and create your admin account.** Run this on the server:

```bash
C="docker compose -f docker-compose.prod.yml --env-file .env.production"
$C run --rm -e SEED_ADMIN_EMAIL=you@yourorg.org -e SEED_ADMIN_PASSWORD='a-long-strong-password' tools npx prisma db seed
$C run --rm tools npx tsx scripts/import-survey.ts "data/private/APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx"
```

Don't set `SEED_DEMO_USERS` in production.

**Finish in the portal:**

1. Sign in at `https://<DOMAIN>/portal/login` and set up 2FA with your authenticator app.
2. When the consent choices are confirmed, go to **Admin → Rounds & publishing → Publish 2026**.

## 8. Add a real domain later

1. Buy a domain, or ask the host organisation for a subdomain such as `readiness.learn.ac.lk`.
2. Create an **A record** that points the name to the droplet's IP.
3. In `.env.production`, change `DOMAIN` and `SITE_URL`, then run `up -d` again (step 6). Caddy gets a new certificate automatically.
4. Verify the domain in Resend (step 4) and update `MAIL_FROM`.
5. Turn on **DNSSEC** at your DNS provider. The benchmark checks NRENs for DNSSEC, so its own site should pass.

## 9. Updates

```bash
cd ~/apac-nren-cyber-readiness && git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker image prune -f
```

## 10. Backups

Back up the database and the uploaded files. Keep copies off the server.

```bash
mkdir -p ~/backups
cat > ~/backup.sh <<'EOF'
#!/bin/sh
cd ~/apac-nren-cyber-readiness
C="docker compose -f docker-compose.prod.yml --env-file .env.production"
$C exec -T db pg_dump -U nren -Fc nren_readiness > ~/backups/db-$(date +%F).dump
$C exec -T app tar -czf - -C /app storage > ~/backups/storage-$(date +%F).tgz
find ~/backups -mtime +30 -delete
EOF
chmod +x ~/backup.sh
(crontab -l 2>/dev/null; echo "30 2 * * * ~/backup.sh") | crontab -
```

Download a copy from time to time with `scp -r deploy@203.0.113.10:~/backups ./backups`, and keep it somewhere private. Test a restore at least once:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T db pg_restore -U nren -d nren_readiness --clean < db-YYYY-MM-DD.dump
```

## 11. Move to a managed database later (about US$15 a month)

1. In DigitalOcean, open **Databases → Create → PostgreSQL 16**, in the same region. Under **Trusted sources**, add the droplet.
2. Take a backup (step 10), then restore it into the new database:

   ```bash
   pg_restore --no-owner -d "<managed connection string>" db-YYYY-MM-DD.dump
   ```

   Run this from the droplet. Install the client first with `apt install postgresql-client-16`.
3. In `.env.production`:
   - Set `DATABASE_URL` to the managed connection string, and keep `?sslmode=require`.
   - Delete the `COMPOSE_PROFILES=localdb` line.
4. Restart:

   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.production up -d --remove-orphans
   ```

   The local db container stops. Keep its volume until you've confirmed everything works.

## Go-live checklist

- [ ] Strong, unique `SESSION_SECRET`, `ENCRYPTION_KEY` and database password; `ENCRYPTION_KEY` stored safely
- [ ] Your admin account signs in with 2FA
- [ ] Resend domain verified, and a test sign-up delivered both emails
- [ ] Firewall allows only ports 22, 80 and 443
- [ ] Nightly backups running, and one restore tested
- [ ] Final content: pages, news, tool links, the final workbook question bank and scoring (run `scripts/upgrade-workbook.ts` before starting the updated app)
- [ ] 2026 results published only after the consent choices are confirmed

## Troubleshooting

| Problem | Check |
| --- | --- |
| The site doesn't load | `docker compose ... ps` and `logs app`. The DNS A record must point to the droplet, and ports 80 and 443 must be open |
| The build is killed or very slow | Swap is missing: repeat the swap step in section 2 |
| No emails arrive | `logs app` shows `Email to … failed`. Check the Resend API key, that `MAIL_FROM` uses a verified domain, and the Resend dashboard logs |
| "Can't reach database server" | The `db` container must be healthy (`ps`), and `DATABASE_URL` must use host `db` and the same password as `POSTGRES_PASSWORD` |
