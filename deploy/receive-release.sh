#!/usr/bin/env bash
# Forced SSH command installed root-owned on Lightsail. Takes no remote shell input.
set -euo pipefail
[[ $# == 1 && $1 == /* ]] || exit 64
project=$1
if (( EUID != 0 )); then
  exec sudo -n "$0" "$project" <<< "${SSH_ORIGINAL_COMMAND:-}"
fi
IFS= read -r -t 15 command || exit 64
pattern='^release ([0-9a-f]{40}) (sha256:[0-9a-f]{64}) (sha256:[0-9a-f]{64}) (sha256:[0-9a-f]{64})$'
[[ $command =~ $pattern ]] || { echo 'Invalid release request.' >&2; exit 64; }
args=("${BASH_REMATCH[@]:1}")
cd "$project"
exec /bin/bash deploy/deploy.sh --release "${args[@]}"
