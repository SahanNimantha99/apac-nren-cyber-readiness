# Moderated cybersecurity news operations

## Apply the release locally

Extract the delivered ZIP into a temporary folder. Copy its contents into the root of the existing checkout (the folder containing `package.json`), merging folders and replacing matching files. Review the result with `git status --short` and `git diff`.

Use Node 22 and the existing local setup in [Automatic deployment](AUTOMATIC-DEPLOYMENT.md). Configure `.env` to use a disposable **local** PostgreSQL database. On a new local installation, copy `.env.example` first. Keep actual production credentials off the test machine. From the reviewed project root run:

```bash
npm ci
npm test
docker compose up -d --build
npx prisma migrate deploy
node --env-file=.env --import tsx scripts/collect-news.ts --sample
npm run build
npm run dev
```

Open `http://localhost:3000/news` and, with an existing admin account and MFA, `http://localhost:3000/portal/admin/news`. The sample command parses a fixed local XML fixture and prints candidates without modifying the database or delivering email. To exercise queued work on your disposable database, request collection in the admin page, run the worker without `--sample`, and check the review queue and collection history. Use test mail credentials when testing actual delivery. Approve one item and check the public page, then reject another item and verify it stays private.

## Release through the existing pipeline

1. Review the migration, dependencies, public news page, administration actions and worker. The existing production gate is `ENABLE_LIGHTSAIL_DEPLOY`. Validate this feature on a pull request before an approved merge. Obtain approval before pushing or activating a release.
2. Use the existing three-image workflow and release procedure. Its checked-out migration is embedded in the ops image. The PostgreSQL backup, named volumes, restic timer, site keys, Caddy and registry checker use the existing deployment configuration. Release initialization adds the news tables and feed subscriptions through `prisma migrate deploy`. See [Automatic deployment](AUTOMATIC-DEPLOYMENT.md).
3. After the approved release passes its health checks, open the admin review page and public news page over HTTPS. Check the seeded subscriptions against the [publisher and feed directory](NEWS-SOURCES.md). Production needs outbound DNS and HTTPS for the feed hosts and the configured mail provider. Existing production Resend SMTP settings supply the sender and credential for news delivery. The web application and ops worker inherit the production environment through Compose. Keep credentials in the existing production environment file.
4. Install the timer below once. Future successful image releases automatically supply the new worker through the existing ops image reference. The timer helper is maintained separately from the image. Reinstall it after an approved change to either timer script.

## Install the five-minute pickup timer

Work on the existing Lightsail installation as the host administrator. Example directory: `/home/ubuntu/nren`. Use the same absolute directory as the live Compose project. The deployment's file allowlist does not automatically copy these timer scripts to the host. On the host, extract both scripts from the installed, approved ops image and review them:

```bash
cd /home/ubuntu/nren
news_setup=$(mktemp -d)
for script in install-news-timer.sh run-news-collector.sh; do
  sudo bash deploy/compose.sh run --rm --no-deps --pull never -T ops \
    cat "/app/deploy/$script" > "$news_setup/$script" || { echo "Extraction failed" >&2; break; }
done
bash -n "$news_setup/install-news-timer.sh"
bash -n "$news_setup/run-news-collector.sh"
less "$news_setup/install-news-timer.sh" "$news_setup/run-news-collector.sh"
```

Stop if either extraction fails or a script is empty. Check that both files are complete before continuing. Store the reviewed helper and register the units:

```bash
sudo bash "$news_setup/install-news-timer.sh"
systemctl list-timers nren-news.timer
sudo systemctl status nren-news.timer --no-pager
sudo journalctl -u nren-news.service --since today --no-pager
```

The timer wakes every five minutes; database settings control the collection interval and daily limit. A manual collection request is picked up on a later wake. To trigger an immediate check under the same locks, run `sudo systemctl start nren-news.service`. A oneshot service normally returns to inactive after it finishes. Review **Collection history** and **Email delivery** in the admin page for outcomes. **Sources & settings** controls publisher subscriptions, category, priority and collection preferences. Public links remain subject to admin review.

Each pickup runs a temporary ops container with a 96 MiB JavaScript heap, 192 MiB memory ceiling, 320 MiB total memory plus swap, and a half-CPU limit. The job yields to a deployment or detected backup. It holds only the deployment lock and reads the backup lock status, allowing a later scheduled backup to start. The helper skips pickups while release recovery is pending or the app is offline. Worker execution is limited to five minutes inside the container. On resource exhaustion or timeout, check the journal and collection history before increasing limits on a 1 GB host.

## Mail, collection limits and audit

No new GitHub secret, production environment variable or subscription is required for the existing Resend SMTP setup. The worker uses the existing `SMTP_PASS` as its Resend API key when `SMTP_HOST=smtp.resend.com`, with the existing verified `MAIL_FROM`. For a standalone development worker using another SMTP provider, an optional server-side `RESEND_API_KEY` supplies the HTTPS credential. The sample command neither connects to feeds nor sends email.

The worker reserves shared local Resend quota with the website before delivery attempts. The news budget stops at 75 attempts per UTC day or 2,250 per UTC month across this app, leaving headroom for other app messages within the free plan's 100/day and 3,000/month. Other applications using the same Resend account consume provider quota independently. Provider rate limits defer delivery. Verify sender/domain and free plan in the Resend account. No billing or subscription API is called. A delivery has one key per event and Admin. Ambiguous sends retry with the same payload and key for less than 24 hours.

Automatic collection runs every 24 hours by default. The settings page accepts 1–100 new candidates per UTC day and 1–30 days of freshness. Pausing stops automatic collection; an explicit Admin request can still run. The timer also handles expiration and queued deliveries. Pending candidates expire after 30 days; approved posts stay public until manually unpublished. The audit log records moderation and configuration changes.

## Pause or recover

- To stop future pickups, run `sudo systemctl disable --now nren-news.timer`. If a pickup is already running, wait for `systemctl is-active nren-news.service` to return `inactive` before maintenance. The database retains subscriptions, reviews and delivery history.
- For a feed outage, inspect the source status and collection history. Fix the public HTTPS feed URL or disable that subscription. Use the replacement URL in a development collection and verify its dated entries before enabling it in production.
- For a delivery problem, check the delivery history, sender verification, production mail settings, outbound HTTPS and quota. Keep credentials and recipient addresses out of shared troubleshooting logs.
- For a failed release, disable the news timer and follow the migration-review and previous-image recovery steps in [Automatic deployment](AUTOMATIC-DEPLOYMENT.md). Review compatibility before reverting images. Leave additive news tables in place for a code rollback. The existing restic recovery procedure restores a snapshot to an empty target when data recovery is necessary.
- To remove the timer integration after disabling it and allowing the active run to finish, remove only `/etc/systemd/system/nren-news.timer`, `/etc/systemd/system/nren-news.service` and `/usr/local/sbin/nren-news-pickup`, then run `sudo systemctl daemon-reload`. The production backup timer has its own units.
