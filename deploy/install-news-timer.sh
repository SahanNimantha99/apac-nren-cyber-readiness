#!/usr/bin/env bash
set -euo pipefail
umask 022

# Execute from the existing production project. Install the audited helper into
# a root-owned location so systemd does not run a copy from an upload directory.
root=$(pwd -P)
source_dir=$(cd "$(dirname "$0")" && pwd -P)
[[ $root =~ ^/[A-Za-z0-9_./-]+$ && -f $root/deploy/compose.sh ]] || {
  echo "Run from the existing production project, using a path without spaces." >&2
  exit 2
}
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
cat > "$stage/nren-news.service" <<UNIT
[Unit]
Description=Collect and moderate toolkit security news
After=network-online.target docker.service nren-backup.service
Wants=network-online.target
Requires=docker.service

[Service]
Type=oneshot
WorkingDirectory=$root
ExecStart=/usr/local/sbin/nren-news-pickup
UMask=0077
TimeoutStartSec=360
Nice=10
UNIT
cat > "$stage/nren-news.timer" <<'UNIT'
[Unit]
Description=Check every five minutes for due toolkit news work

[Timer]
OnCalendar=*-*-* *:0/5:00
AccuracySec=15s
Persistent=true
Unit=nren-news.service

[Install]
WantedBy=timers.target
UNIT
if [[ ${1:-} == --render && $# == 2 ]]; then
  # Validate packaging or review the generated units without installing them.
  install -m 0644 "$stage"/nren-news.{service,timer} "$2/"
  exit 0
fi
[[ $# == 0 && $EUID == 0 ]] || { echo "Run with sudo, or use --render EXISTING_DIRECTORY for review." >&2; exit 2; }
[[ -f .env.production && -f docker-compose.prod.yml ]] || { echo "Existing production config required." >&2; exit 1; }
install -o root -g root -m 0755 "$source_dir/run-news-collector.sh" /usr/local/sbin/nren-news-pickup
install -o root -g root -m 0644 "$stage"/nren-news.{service,timer} /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now nren-news.timer
systemctl list-timers nren-news.timer
