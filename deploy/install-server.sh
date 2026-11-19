#!/usr/bin/env bash
# Run once on a fresh Ubuntu 24.04 Lightsail server, as root.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo 'Run with sudo.'; exit 1; }
. /etc/os-release
[[ "$ID" = ubuntu ]] || { echo 'Ubuntu required.'; exit 1; }
apt-get update
apt-get install -y ca-certificates curl gnupg python3 unzip restic
if ! command -v docker >/dev/null; then
 install -m 0755 -d /etc/apt/keyrings
 curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
 chmod a+r /etc/apt/keyrings/docker.asc
 printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu %s stable\n' "$(dpkg --print-architecture)" "$VERSION_CODENAME" > /etc/apt/sources.list.d/docker.list
 apt-get update
 apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker
if ! swapon --show --noheadings | grep -q .; then
 if [[ -e /swapfile ]]; then echo '/swapfile exists but is inactive; inspect it before continuing.'; exit 1; fi
 fallocate -l 2G /swapfile
 chmod 600 /swapfile
 mkswap /swapfile
 swapon /swapfile
 echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
printf 'vm.swappiness=10\nvm.vfs_cache_pressure=50\n' > /etc/sysctl.d/90-nren.conf
sysctl --system >/dev/null
# Docker logs also have per-container limits in Compose.
mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=100M\n' > /etc/systemd/journald.conf.d/nren.conf
systemctl restart systemd-journald
docker compose version
free -h
