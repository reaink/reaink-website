#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "[deploy] Pulling latest reaink-website image..."
docker compose pull reaink-website

echo "[deploy] Recreating reaink-website..."
docker compose up -d --no-deps --force-recreate reaink-website

echo "[deploy] Waiting for health check..."
for i in $(seq 1 15); do
  if docker exec reaink-website wget -qO- http://127.0.0.1/ >/dev/null 2>&1; then
    echo "[deploy] reaink-website is healthy!"
    docker image prune -f --filter "until=72h" >/dev/null || true
    exit 0
  fi
  sleep 1
done

echo "[deploy] Health check timed out." >&2
docker logs --tail 30 reaink-website >&2
exit 1
