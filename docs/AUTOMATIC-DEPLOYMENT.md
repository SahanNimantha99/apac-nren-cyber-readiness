# Deploy from GitHub to the existing Lightsail installation

The workflow is `.github/workflows/production.yml`. Pull requests run tests. A push to `main` runs the tests, builds the three amd64 images, starts them against a disposable PostgreSQL database, and publishes the tested images. Lightsail then pulls those exact digests. Production activation requires the repository variable in step 6. A short maintenance window covers the consistent backup, migration and restart.

## 1. Apply and test locally

Extract the complete project to a separate directory. To apply it to your Git working tree, copy the project **contents**, including `.github`, into your existing checkout. Retain your local `.git`, `.env`, private workbooks and storage. Review the result with `git status --short` and `git diff`. Use your existing Compose project directory or existing project name to reconnect to your local development database.

With Node 22 and Docker Desktop running, open a terminal in the project root. For a fresh local checkout, first copy `.env.example` to `.env` (PowerShell: `Copy-Item .env.example .env`). Keep your existing settings if the file already exists.

```sh
npm ci
docker compose up -d --build
npx prisma migrate deploy
npm run dev
```

Open **http://localhost:3000** and **http://localhost:3000/registry-checker**. Use this website URL for the checker so the portal session and proxy are present. On an empty **development** database, run `npx prisma db seed` once before using the portal. Existing installations can use their existing accounts. On subsequent launches use `docker compose up -d` and `npm run dev`. Sign in with your existing password and authenticator. Open your name to access the portal or sign out. Check the public page and checker in both themes, including mobile.

To reproduce the CI tests, use Bash, Python 3.12, Node 22 and a **separate** local PostgreSQL service. The test suite resets the database named `nren_workbook_test`. One reproducible configuration is below. It uses a dedicated container and ephemeral credentials. Stop other web/checker test servers listening on ports 3000 or 8778.

```bash
docker run --name nren-ci-postgres -d -p 127.0.0.1:55432:5432 \
  -e POSTGRES_USER=nren -e POSTGRES_PASSWORD=disposable-ci \
  -e POSTGRES_DB=nren_workbook_test postgres:16-alpine
export DATABASE_URL=postgresql://nren:disposable-ci@127.0.0.1:55432/nren_workbook_test
export SITE_URL=http://127.0.0.1:3000
export SESSION_SECRET=synthetic-session-secret-only-for-ci-runs
export NREN_SURVEY_SECRET="$SESSION_SECRET"
export ENCRYPTION_KEY=synthetic-encryption-key-only-for-ci-runs
export REGISTRY_CHECKER_URL=http://127.0.0.1:8778
runtime=$(mktemp -d)
python3 -m venv "$runtime/venv"
source "$runtime/venv/bin/activate"
pip install -r services/registry-checker/requirements.txt
npm ci
npm install --prefix "$runtime/ui" playwright@1.56.1
"$runtime/ui/node_modules/.bin/playwright" install --with-deps chromium
export PLAYWRIGHT_MODULE="$runtime/ui/node_modules/playwright/index.mjs"
bash scripts/ci-test.sh
```

After the test run, stop the disposable database with `docker stop nren-ci-postgres`. Close that terminal to discard its test environment variables.

## 2. Run the first GitHub build with deployment disabled

1. In the repository, open **Settings → Actions → General** and allow the GitHub-owned checkout and setup-node actions. The workflow uses job-scoped permissions. Tests and deployment request `contents: read`. Only the image job requests `packages: write`. The automatically supplied `GITHUB_TOKEN` publishes packages.
2. Under **Settings → Secrets and variables → Actions → Variables**, leave the **repository** variable `ENABLE_LIGHTSAIL_DEPLOY` absent or set it to `false`.
3. After you approve the changes, commit the reviewed files, including the workflow, and push to `main`. In **Actions → Toolkit CI and production release**, confirm that **test** and **images** pass and **deploy** is skipped. Check branch protection and restrict who can edit workflows and push to `main`. Code accepted there will run in production.
4. Find the three packages in the owner account's **Packages**. Their common prefix is `ghcr.io/sahannimantha99/apac-nren-cyber-readiness-` and their suffixes are `app`, `ops`, and `checker`. Each image has a `sha-<40-character-commit>` tag. For previously created packages, open **Package settings → Manage Actions access**, add this repository and give it **Write** access. For private packages, also grant **Read** to the account the server will use.

## 3. Prepare the existing Lightsail deployment

These commands assume the existing project is **/home/ubuntu/nren** on x86-64 Ubuntu. Substitute the actual existing absolute directory everywhere if yours differs. Keep the original `COMPOSE_PROJECT_NAME`, environment files, five named volumes, private workbook, domain, SMTP and encryption keys. The workflow performs updates to an installed database. Fresh installations and disaster recovery use `docs/DEPLOY.md`.

On the server, from an administrator session:

```bash
cd /home/ubuntu/nren
uname -m
sudo docker compose version
sudo bash deploy/compose.sh ps
sudo bash deploy/compose.sh ps --status running -q db
sudo test -s .env.production && sudo test -s .backup.env
python3 --version
restic version
free -h
swapon --show
df -h .
sudo docker system df
systemctl list-timers nren-backup.timer
```

Expect `x86_64`, Compose v2 with `up --wait`, Python 3.10+, a running production database, sufficient disk for three additional images and one backup staging directory, and the existing swap arrangement. Run `sudo bash deploy/backup.sh` during a maintenance window and confirm that the encrypted off-server backup completes. The backup stops app and checker writers briefly. The automated release keeps writers stopped until migration and restart.

Copy **only the deployment scripts for initial setup** to a temporary staging directory on the host. From your workstation in the extracted project root (replace `HOST` and use your usual administrator SSH key):

```bash
ssh ubuntu@HOST 'mkdir -p ~/nren-ci-setup'
scp deploy/{deploy.sh,backup.sh,verify.sh,release_config.py,receive-release.sh} ubuntu@HOST:~/nren-ci-setup/
```

Perform this one-time install outside a running backup or deployment. From the administrator session:

```bash
cd /home/ubuntu/nren
sudo install -m 0755 ~/nren-ci-setup/{deploy.sh,backup.sh,verify.sh} deploy/
sudo install -m 0644 ~/nren-ci-setup/release_config.py deploy/release_config.py
sudo install -o root -g root -m 0755 ~/nren-ci-setup/receive-release.sh /usr/local/sbin/nren-receive
```

Keep the existing Compose file and Caddyfile in place for the first backup. Each release extracts its new Compose file, Caddyfile and deployment scripts from the tested ops image. The small root-owned SSH receiver is installed separately and can be reviewed and updated manually if its protocol changes.

For **private GHCR** images, create a GitHub **classic PAT** with just `read:packages` under an account with read access to all three packages. Authorize SSO if required. On Lightsail, authenticate the same Docker client used by the root deploy process:

```bash
read -rsp 'GHCR read-only token: ' registry_token; echo
printf '%s' "$registry_token" | sudo docker login ghcr.io -u YOUR_GITHUB_LOGIN --password-stdin
unset registry_token
```

A public package can be pulled anonymously. Test access with the published tag from step 2 using `sudo docker pull ghcr.io/sahannimantha99/apac-nren-cyber-readiness-app:sha-YOUR_COMMIT`. Rotate the read token on the host before it expires. The S3 credentials and restic password stay in the existing server-side backup configuration.

## 4. Configure a restricted SSH key

On your workstation, run `ssh-keygen -t ed25519 -f ~/.ssh/nren-production-actions -C nren-production-actions`. Use an empty passphrase for this dedicated unattended key. Upload the **public** half using your administrator login:

```bash
scp ~/.ssh/nren-production-actions.pub ubuntu@HOST:~/nren-ci-setup/actions.pub
```

On Lightsail, create a dedicated user and force its key to run the release receiver. Run these commands once. Keep the deploy user outside the docker and sudo groups. The sudoers file grants a single command with a fixed production directory.

```bash
sudo adduser --disabled-password --gecos '' nren-release
sudo install -d -m 0700 -o nren-release -g nren-release /home/nren-release/.ssh
{ printf 'restrict,command="/usr/local/sbin/nren-receive /home/ubuntu/nren" '; cat ~/nren-ci-setup/actions.pub; } \
  | sudo tee /home/nren-release/.ssh/authorized_keys >/dev/null
sudo chown nren-release:nren-release /home/nren-release/.ssh/authorized_keys
sudo chmod 0600 /home/nren-release/.ssh/authorized_keys
printf '%s\n' 'nren-release ALL=(root) NOPASSWD: /usr/local/sbin/nren-receive /home/ubuntu/nren' \
  | sudo tee /etc/sudoers.d/nren-release >/dev/null
sudo chmod 0440 /etc/sudoers.d/nren-release
sudo visudo -cf /etc/sudoers.d/nren-release
```

The receiver permits one release command containing a commit and three SHA-256 digests from the fixed project packages. It rejects shell commands, port forwarding and interactive sessions. Protect the ability to publish those packages as production access.

From the trusted Lightsail console, obtain the **actual server public host key**. Replace `HOST` below with the exact static IP or DNS name you will put in GitHub:

```bash
printf '%s ' 'HOST'
cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub
```

The two commands print one known-hosts line, such as `HOST ssh-ed25519 AAAA…`. Copy that complete line. Verify the host key through the Lightsail console again if it changes.

Configure **Lightsail → instance → Networking → IPv4 firewall** so the deploy runner can reach TCP 22. The existing operator-only /32 rule excludes standard GitHub-hosted runners. If your runner has fixed egress, add its /32 and set the deploy job's `runs-on` to its GitHub runner label. For the supplied `ubuntu-24.04` runner, the source IP varies. An installation that permits public SSH can allow TCP 22 from any IPv4 address after verifying key-only SSH access for the host. If policy requires an IP allowlist, use fixed egress. Keep the existing HTTPS rule for TCP 443 and the database, app and checker ports private.

## 5. Set the three production secrets

In **Settings → Environments**, create **production**, restrict its deployment branches to **main**, and add these **environment secrets**. For fully automatic deployment, configure this environment without a required reviewer. You may keep a reviewer for the first rollout.

| Secret | Exact value |
|---|---|
| `LIGHTSAIL_HOST` | The host name or IPv4 address from the known-hosts line, without a scheme, port or path |
| `LIGHTSAIL_DEPLOY_KEY` | The whole private file `~/.ssh/nren-production-actions`, including the BEGIN and END lines |
| `LIGHTSAIL_KNOWN_HOSTS` | The verified single-line host entry from step 4 |

The workflow uses port 22 and the `nren-release` user. It sends a commit and digests over SSH. GitHub needs no PostgreSQL, SMTP, restic, AWS, session or field-encryption secrets.

## 6. Enable and verify the first release

1. After the build-only run passes, set the **repository variable** `ENABLE_LIGHTSAIL_DEPLOY` to `true`. Configure it under **Settings → Secrets and variables → Actions → Variables**, outside the environment.
2. Schedule a short maintenance window. Open **Actions → Toolkit CI and production release → Run workflow**, select **main**, and run it. Later pushes to `main` trigger the same pipeline automatically.
3. After the deploy job turns green, run the commands below on Lightsail. Compare the recorded commit with the GitHub run, then sign in on the public site and open the checker. Complete a test lookup and download its report.

```bash
cd /home/ubuntu/nren
sudo cat .deployed-revision
sudo bash deploy/compose.sh ps
sudo bash deploy/verify.sh
```

The workflow serializes runs for `main` and skips a superseded revision before SSH. The server also locks deployments and backups, pulls images sequentially, verifies their revision labels, compares resolved volume identities, validates Caddy, creates a restic snapshot, and runs `prisma migrate deploy` with writers stopped. After recreation it checks PostgreSQL, the Next.js health endpoint, the Python service and the checker through public HTTPS. In-memory checker jobs should finish before the maintenance window.

## Failure and recovery

- **Test, build, pull, revision, storage or candidate validation failure** stops the release before migration. A backup failure aborts the update and attempts to resume previously running writers.
- **Migration, startup or health failure** marks the Actions run failed. On the host, `.deploy-review-required` records the attempted revision and the private recovery directory. Later automatic releases stop until an operator reviews it. Set the GitHub enable variable to `false` while investigating. Inspect `sudo bash deploy/compose.sh ps` and targeted service logs on the host. Keep logs and environment snapshots private.
- **Recovery files** are under `.releases/<commit>.<suffix>/previous/`. This includes the previous image references, environment, Compose file, Caddy configuration and scripts. Once migration has begun, check the Prisma migration status and whether the previous application is compatible with the current database before restoring any image references. Use `sudo bash deploy/compose.sh run --rm --no-deps ops npx --no-install prisma migrate status`. For a failed migration, diagnose the SQL and apply Prisma's documented recovery procedure for that migration. Avoid retrying a destructive change blindly.
- For data recovery, use the encrypted pre-release snapshot and the existing `deploy/restore.sh --empty-target SNAPSHOT_ID` procedure on a separate empty target. Validate it before switching traffic. Routine deployments never run database reset, seed, restore or volume deletion.
- After correcting the cause, verifying database state and confirming the recovery plan, remove the review marker with `sudo rm .deploy-review-required`, re-enable the repository variable, and dispatch the current `main` revision. Keep the current and previous working image digests and snapshots. Review `sudo docker system df` and `sudo du -sh .releases backups` regularly. Remove obsolete release-specific images and snapshots only after verifying retention. Keep volume pruning out of deployment automation.

GitHub reference documents are [Publishing Docker images](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images) and [Working with GHCR](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).
