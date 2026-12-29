#!/usr/bin/env bash
# Install once on Lightsail, from the production directory, using the reviewed
# helper beside this installer. --render writes units only (no systemd changes).
set -euo pipefail
umask 022
root=$(pwd -P)
source_dir=$(cd "$(dirname "$0")" && pwd -P)
[[ $root =~ ^/[A-Za-z0-9_./-]+$ && -f $root/deploy/compose.sh ]] || {
  echo "Run from the existing production project, using a path without spaces." >&2
  exit 2
}
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
cat > "$stage/nren-ai-maintenance.service" <<UNIT
[Unit]
Description=Expire old toolkit AI conversations and usage records
After=network-online.target docker.service nren-backup.service nren-news.service
Wants=network-online.target
Requires=docker.service

[Service]
Type=oneshot
WorkingDirectory=$root
ExecStart=/usr/local/sbin/nren-ai-maintenance
UMask=0077
TimeoutStartSec=360
Nice=10
UNIT
cat > "$stage/nren-ai-maintenance.timer" <<'UNIT'
[Unit]
Description=Daily toolkit AI maintenance at 21:17 UTC

[Timer]
OnCalendar=*-*-* 21:17:00 UTC
AccuracySec=1min
Persistent=true
Unit=nren-ai-maintenance.service

[Install]
WantedBy=timers.target
UNIT

if [[ ${1:-} == --render && $# == 2 ]]; then
  install -m 0644 "$stage"/nren-ai-maintenance.{service,timer} "$2/"
  exit 0
fi
[[ $# == 0 && $EUID == 0 ]] || { echo "Run with sudo, or use --render EXISTING_DIRECTORY." >&2; exit 2; }
[[ -f .env.production && -f docker-compose.prod.yml && -d backups ]] || { echo "Existing production configuration required." >&2; exit 1; }
bash -n "$source_dir/run-ai-maintenance.sh"
install -o root -g root -m 0755 "$source_dir/run-ai-maintenance.sh" /usr/local/sbin/nren-ai-maintenance
install -o root -g root -m 0644 "$stage"/nren-ai-maintenance.{service,timer} /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now nren-ai-maintenance.timer
systemctl list-timers nren-ai-maintenance.timer
