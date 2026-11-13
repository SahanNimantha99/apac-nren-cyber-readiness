#!/usr/bin/env bash
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo 'Run with sudo.'; exit 1; }
cd "$(dirname "$0")/.."
root=$PWD
[[ "$root" != *' '* ]] || { echo 'Use an installation path without spaces.'; exit 1; }
cat > /etc/systemd/system/nren-backup.service <<UNIT
[Unit]
Description=NREN encrypted off-server backup
After=docker.service network-online.target
[Service]
Type=oneshot
WorkingDirectory=$root
ExecStart=/bin/bash $root/deploy/backup.sh
Nice=10
UNIT
cat > /etc/systemd/system/nren-backup.timer <<'UNIT'
[Unit]
Description=Daily NREN backup at 02:30 UTC
[Timer]
OnCalendar=*-*-* 02:30:00 UTC
RandomizedDelaySec=300
Persistent=true
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now nren-backup.timer
