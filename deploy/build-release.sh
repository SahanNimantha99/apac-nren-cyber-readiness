#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
tag=${1:-release1}
[[ "$tag" =~ ^[a-zA-Z0-9_.-]+$ ]] || exit 2
docker buildx build --platform linux/amd64 --target runner --load -t "nren-app:$tag" .
docker buildx build --platform linux/amd64 --target ops --load -t "nren-ops:$tag" .
docker buildx build --platform linux/amd64 --load -t "nren-checker:$tag" ./services/registry-checker
docker save -o "deploy-images-$tag.tar" "nren-app:$tag" "nren-ops:$tag" "nren-checker:$tag"
