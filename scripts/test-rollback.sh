#!/usr/bin/env bash
# Proves the rollback works: deploys a good release, then one whose API never
# answers, and checks the good one is back with its data. Cleans up afterwards.
# Usage: scripts/test-rollback.sh   (needs ledgerline-api:local and ledgerline-web:local)
set -euo pipefail
cd "$(dirname "$0")/.."

export IMAGE_PREFIX=ledgerline WEB_PORT="${WEB_PORT:-8089}"
url="http://localhost:$WEB_PORT/api/v1/transactions"
project=ledgerline-staging

if [[ -n "$(docker ps -aq --filter "label=com.docker.compose.project=$project")" ]]; then
  echo "A staging release already exists on this machine, so this test will not touch it"
  exit 2
fi
trap 'docker compose -p "$project" down -v >/dev/null 2>&1' EXIT

docker tag ledgerline-api:local ledgerline-api:good
docker tag ledgerline-web:local ledgerline-web:good
docker tag ledgerline-web:local ledgerline-web:bad
printf 'FROM ledgerline-api:local\nCMD ["node", "-e", "setInterval(() => {}, 1000)"]\n' | docker build -q -t ledgerline-api:bad - >/dev/null

scripts/deploy.sh staging good
curl -fsS -X POST -H 'Content-Type: application/json' -d '{"text":"Keep me","amount":1}' "$url" >/dev/null

echo "--- deploying a broken release on purpose"
if scripts/deploy.sh staging bad; then
  echo "FAIL: the broken release was accepted"; exit 1
fi

image=$(docker inspect -f '{{.Config.Image}}' "$(docker compose -p "$project" ps -q api)")
[[ "$image" == ledgerline-api:good ]] || { echo "FAIL: running $image"; exit 1; }
[[ "$(curl -fsS "$url")" == *"Keep me"* ]] || { echo "FAIL: data was lost"; exit 1; }
echo "PASS: rolled back to the good release and kept the data"
