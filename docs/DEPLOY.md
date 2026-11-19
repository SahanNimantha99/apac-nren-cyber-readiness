# Lightsail deployment

This release keeps Next.js, PostgreSQL, Prisma and the Python Registry Checker. The only new product feature is **Project Viewer**. No earlier patch is required. Use this complete project as your source, while retaining your current `.env`, `data/private` and `storage` separately.

## What runs on the server

Ubuntu 24.04, the $7/month Linux **IPv4** Lightsail plan: 1 GB RAM, 2 vCPUs, 40 GB disk. PostgreSQL is included in the containers; do not buy a separate managed database. The CPUs are burstable. This configuration is for a small, lightly used project; it is not a guarantee for high concurrent traffic. Backups, domain registration and any email-provider charges are separate.

| Container | Purpose | RAM ceiling |
|---|---|---:|
| app | Next.js standalone production server | 384 MB |
| db | PostgreSQL 16, persistent volume | 192 MB |
| registry-checker | All eight Python checks, one job at a time | 192 MB |
| caddy | HTTPS reverse proxy | 64 MB |

The host gets 2 GB swap as a safety margin. Swap is not extra physical RAM. Node's heap is capped at 256 MB; PostgreSQL uses three application connections, 48 MB shared buffers and a 20-connection server ceiling. The migration image runs only during maintenance. Builds happen on your PC, never on the server.

Only TCP 443 is published. Caddy uses the TLS-ALPN certificate challenge on 443, so port 80 is not required and HTTP addresses will not redirect: use `https://`. PostgreSQL, Next.js, Python and Mailpit have no public ports in production. Mailpit is not in production at all.

## Before the one-hour deployment window

Do these before the server/domain are ready. Download/build time, DNS propagation and account verification can otherwise exceed an hour.

1. Install Docker Desktop on your Windows PC and select **Linux containers**. Allocate enough memory for a Next.js build (4 GB available to Docker is a practical starting point).
2. Extract this project into a new folder. Keep your working project and database untouched until the deployed copy is verified.
3. In PowerShell, in the new project folder, run:

   ```powershell
   powershell -ExecutionPolicy Bypass -File deploy/build-release.ps1 -Tag release1
   ```

   This creates `deploy-images-release1.tar` with the app, one-off administration image and Python service. No private survey or `.env` files are baked into it. Stop if any build fails. On Linux, use `bash deploy/build-release.sh release1`.
4. Verify your sending domain with your SMTP provider and obtain credentials for port 465 or 587. Keep the current SMTP configuration if it already works. Do not use SMTP port 25. The application still uses its existing invitation/reset email and 2FA flows.
5. Save the **exact existing** `SESSION_SECRET`, `ENCRYPTION_KEY` and `REGISTRY_CHECKER_SECRET` if one was configured. The local checker may never have had a fixed checker secret; in that case the configuration prompt can generate its first production secret. Losing/changing `ENCRYPTION_KEY` makes existing authenticator secrets unreadable. This release does not rotate any keys.
6. Prepare an encrypted off-server backup destination as described below.

## 1. Create the AWS server

1. Open **Amazon Lightsail → Create instance**.
2. Select a nearby region (for example Singapore), Linux/Unix, **OS Only → Ubuntu 24.04 LTS**, and the **$7 IPv4 plan with 1 GB RAM**. Choose an x86-64 instance: the supplied build scripts target `linux/amd64`.
3. Download/save the SSH private key. Give the instance a recognisable name.
4. After it starts, go to **Networking → Create static IP**, create one in the same region and attach it. Use this static IP for DNS, never the temporary address.
5. In the instance's **Networking** firewall, remove the default HTTP rule. Allow only:
   - TCP **443** from anywhere.
   - TCP **22** from **your current public IP /32**. Enable Lightsail browser SSH access if you want the console connection as well.
6. Disable IPv6 for the initial deployment, or apply the same restrictions to its separate firewall. Do not leave a permissive IPv6 rule. Do not add ports 3000, 5432, 54329, 8765, 8025 or 1025.

## 2. Set DNS

At the domain's DNS provider, create an **A** record for the chosen hostname pointing to the Lightsail static IPv4 address. For `readiness.example.org`, the name is normally `readiness`; for a root domain, normally `@`. The example is explanatory: use your actual domain.

Remove any conflicting A or AAAA record for that hostname. Use DNS-only mode if your provider offers a proxy. If you have restrictive CAA records, allow `letsencrypt.org`. Check from your PC:

```powershell
nslookup YOUR_HOSTNAME
```

It must return the static IP. HTTPS issuance cannot complete until DNS is correct and 443 reaches Caddy. Do not keep rebuilding the application while waiting for DNS.

## 3. Transfer the project and images

Connect using Lightsail's browser SSH or your SSH key. In SSH:

```bash
mkdir -p ~/nren
```

Use WinSCP (SFTP, host = static IP, user = `ubuntu`, your SSH key) to upload the **contents** of the new project to `/home/ubuntu/nren/`. Upload `deploy-images-release1.tar` there too. Do not upload `node_modules` or `.next`. Keep private data outside Git.

In SSH:

```bash
cd ~/nren
sudo bash deploy/install-server.sh
sudo docker load -i deploy-images-release1.tar
```

The installer installs Docker/Compose, restic, Python and 2 GB swap. It does not modify the Lightsail firewall. Use `sudo` for the Docker commands below; joining the Docker group also grants root-equivalent access.

## 4. Move your existing data — recommended for this project

Your uploaded ZIP does **not** contain the live PostgreSQL database. Do not seed an empty replacement and assume it contains your imported survey and accounts.

On Windows, stop the local website (Ctrl+C) and avoid making further changes during transfer. Leave the local database running. Let active Registry Checker jobs finish before exporting. Copy `deploy/export-local.ps1` into your **existing working project** and run it there:

```powershell
powershell -ExecutionPolicy Bypass -File deploy/export-local.ps1
```

It creates `data/private/database.dump` without PowerShell binary redirection. If you use the normal local `storage` folder, it also creates `data/private/storage.tar.gz`. It also exports checker files when the local checker is running. If uploads are instead in a Docker volume, export that volume to a tar archive using the same path layout; do not copy the raw PostgreSQL data directory.

Upload your entire `data/private` directory via SFTP to `~/nren/data/private`. This includes the original Excel workbook, named exactly:

`APAC NREN Cybersecurity Readiness Benchmark 2026.xlsx`

The workbook remains private and is mounted read-only into Python. Existing imported survey scores/answers move with the database; **do not re-import the survey unnecessarily**.

In SSH:

```bash
cd ~/nren
python3 deploy/configure.py
```

Enter your actual domain, SMTP settings and paste the three original secrets when prompted. The script creates `.env.production` with restrictive permissions. It generates a new PostgreSQL password for the new empty Docker volume; this does not alter your original local database. On subsequent upgrades, do not run this generator again or change the database password casually.

Configure the off-server repository in step 5 now, then:

```bash
sudo bash deploy/compose.sh up -d --wait db
sudo bash deploy/import-existing.sh data/private/database.dump
# Only if you have an existing storage archive:
sudo bash deploy/compose.sh run --rm --no-deps -T --user root --entrypoint tar app xzf - -C /app/storage < data/private/storage.tar.gz
# Only if you exported checker files:
sudo bash deploy/compose.sh run --rm --no-deps -T --user root --entrypoint tar registry-checker xzf - -C /data < data/private/checker.tar.gz
sudo bash deploy/compose.sh run --rm --no-deps --user root --entrypoint sh registry-checker -c 'chown -R checker:checker /data'
sudo bash deploy/deploy.sh
```

The importer refuses a non-empty target. The deployment script backs up an existing database, stops the application for migration, uses only `prisma migrate deploy`, repairs upload-volume ownership and starts the services. It never runs reset, db push, seed or the workbook-upgrade script. A failed migration leaves the app stopped for investigation rather than starting against a partly upgraded schema.

**Existing server upgrades:** keep the same project directory, `COMPOSE_PROJECT_NAME`, volume names, `.env.production` and original keys. Do not copy local development Compose settings over production. Never use `docker compose down -v` or `docker volume prune`.

### Truly empty installation only

If there are no existing users, answers or encrypted data to preserve, use `python3 deploy/configure.py --fresh`, then `sudo bash deploy/deploy.sh`, then `sudo bash deploy/bootstrap.sh`. Bootstrap asks for a strong admin password and seeds the 27 NRENs and framework with no demo accounts. This is **not** the migration path for your existing database.

## 5. Set up encrypted off-server backups

The backup script uses restic encryption before uploading. A private S3 bucket is convenient in AWS but incurs small storage/request charges outside the $7 server fee. You can use an existing restic-compatible SFTP repository instead.

1. Create an S3 bucket in your selected region. Keep **Block all public access ON** and default server-side encryption enabled. Do not make a public website bucket.
2. Create a dedicated IAM identity for backups. Give access only to this bucket/prefix, using `deploy/backup-policy.example.json` with your bucket name substituted. Use no AWS administrator credentials.
3. Create an access key for that identity and save it securely.
4. On the server:

   ```bash
   cd ~/nren
   cp deploy/backup.env.example .backup.env
   chmod 600 .backup.env
   nano .backup.env
   ```

   Set the correct bucket URL/region, access key and secret. Set `RESTIC_PASSWORD` to a new strong random password; **save it separately off-server** in a password manager. Without it, backups cannot be decrypted. This password is different from the application's encryption key.
5. Initialise once:

   ```bash
   sudo bash -c 'set -a; source .backup.env; set +a; restic init'
   ```

6. After the first successful deployment:

   ```bash
   sudo bash deploy/backup.sh
   sudo bash deploy/install-backup-timer.sh
   sudo systemctl list-timers nren-backup.timer
   ```

Backups include a PostgreSQL custom dump, private workbook/coding files, uploaded evidence/tools, checker reports, production configuration and the original keys. The script briefly stops the app/checker so the DB and evidence files agree, restarts them, uploads the encrypted snapshot and checks the repository. Failed uploads leave the local recovery copy in `backups/`; inspect errors and retry. Keep that folder private.

Review failures with `sudo journalctl -u nren-backup.service --since yesterday`. The timer runs daily around 02:30 UTC. It does not send failure emails. Check it regularly. After verifying restore capability, optionally apply retention monthly:

```bash
sudo bash -c 'set -a; source .backup.env; set +a; restic forget --tag nren --host nren-production --group-by host,tags --keep-daily 7 --keep-weekly 4 --keep-monthly 3 --prune'
```

### Restore after server loss

Use a **fresh empty** server/project. Install Docker/restic, upload the matching project and release images, and recover `.env.production` from your secure copy. Keep its original encryption keys. Recreate `.backup.env` using the separately saved restic password.

```bash
sudo bash -c 'set -a; source .backup.env; set +a; restic snapshots'
sudo bash deploy/restore.sh --empty-target SNAPSHOT_ID
sudo bash deploy/deploy.sh
```

Restore refuses to replace a non-empty database. It verifies checksums and that encryption/session/checker keys match, restores PostgreSQL in one transaction and restores file volumes. It deliberately leaves the downloaded private recovery files until you verify the restored site. Remove that printed recovery folder securely afterwards. Test this recovery procedure on a separate server before relying on it as your only backup.

If the only copy of `.env.production` is in restic, first use `restic restore SNAPSHOT_ID --target /root/nren-recovery`, locate its `.env.production` and copy it into the project. Keep the new server's DB credentials consistent with its empty database. Never publish this recovery directory.

## 6. Verify before handing the site to users

```bash
cd ~/nren
sudo bash deploy/verify.sh
sudo bash deploy/compose.sh logs --tail=80 caddy
sudo docker stats --no-stream
```

Then open **https://your-domain** and check:

- Home, results, self-assessment and all downloads retain the current design.
- All 27 NRENs are present; missing respondents still show “Survey not submitted”.
- Existing admin password and authenticator code work. Do not reset MFA just because a key was copied incorrectly.
- Invite a Project Viewer from **Admin → Sign-ups & users**. Verify the invitation/reset email actually arrives. Sign in as Viewer and check named results/CSV. Admin pages and private evidence must be inaccessible.
- Use a designated test NREN/round to save as editor, send to approver, submit, see the admin queue and approve. Do not manufacture changes to real approved data for this check.
- Start a Registry Checker run. All eight sections and report downloads must appear. APCERT remains the existing manual review check; unavailable upstream data must show its real status. Survey details remain restricted to their existing authorised roles.
- Restart the stack (`sudo bash deploy/compose.sh restart`), then confirm data/uploads remain.
- Run an off-server backup and inspect the timer status.

## Updates and troubleshooting

Build a new tag on your PC, e.g. `release2`. Upload/load its image archive. Save a private copy of `.env.production`, then change only `APP_IMAGE`, `OPS_IMAGE`, `CHECKER_IMAGE` to the matching new tag. Run `sudo bash deploy/deploy.sh`. It backs up before migration. Retain the previous image archive and source release until the new one is verified. Do not automatically downgrade a database after a migration; use a matching tested backup on an empty target if recovery is needed.

Useful commands:

```bash
sudo bash deploy/compose.sh ps
sudo bash deploy/compose.sh logs --tail=100 app registry-checker db
sudo docker stats --no-stream
free -h
df -h
sudo journalctl -u nren-backup.service --since yesterday
```

If Caddy cannot obtain a certificate, check A/AAAA records, TCP 443, CAA and DNS proxying. If containers are killed for memory, check `docker inspect` for `OOMKilled` and reduce simultaneous usage; sustained swap or repeated OOM needs a larger plan. Do not lower password hashing cost or disable 2FA. Checker jobs run sequentially on this size server. Large file uploads and simultaneous report exports can still create memory pressure.

After a verified upload and backup, remove the image `.tar` from the server to save space; keep your off-server release copy. Avoid automatic image pruning until you know which release you need for recovery.

## Verification scope for this delivery

See `docs/DEPLOYMENT_TESTS.md` for executed checks and remaining environment checks. Local production builds and browser/database tests do not establish real Lightsail memory headroom, public HTTPS issuance or SMTP delivery. Docker startup, off-server restore and these external services must be verified on the target. The scripts include checks for this; there is no promise of “100%” operation without that final deployment test.

## Official setup references

- AWS plan: https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-bundles.html
- Static IP: https://docs.aws.amazon.com/lightsail/latest/userguide/lightsail-create-static-ip.html
- Firewall: https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-editing-firewall-rules.html
- Docker Ubuntu installation: https://docs.docker.com/engine/install/ubuntu/
- Caddy automatic certificates: https://caddyserver.com/docs/automatic-https
