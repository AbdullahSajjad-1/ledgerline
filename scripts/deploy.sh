#!/usr/bin/env bash
# Deploys one image tag with Docker Compose and checks it. If the new release
# is unhealthy, puts the previous tag back and exits with an error.
# Usage: IMAGE_PREFIX=ghcr.io/owner/ledgerline scripts/deploy.sh <staging|production> <tag>
set -euo pipefail
cd "$(dirname "$0")/.."

environment="${1:?Usage: deploy.sh <staging|production> <tag>}"
new_tag="${2:?Usage: deploy.sh <staging|production> <tag>}"

case "$environment" in
  staging) default_port=8081 ;;
  production) default_port=8080 ;;
  *) echo "Unknown environment: $environment"; exit 2 ;;
esac

export COMPOSE_PROJECT_NAME="ledgerline-$environment"
export WEB_PORT="${WEB_PORT:-$default_port}"

current_tag() {
  local id
  id=$(docker compose ps -q api)
  [[ -z "$id" ]] || docker inspect -f '{{.Config.Image}}' "$id" | sed 's/.*://'
}

release() {
  echo "Releasing $1 to $environment"
  TAG="$1" docker compose up -d --no-build --wait --wait-timeout 120 &&
    scripts/smoke-test.sh "http://localhost:$WEB_PORT"
}

previous_tag=$(current_tag)

if release "$new_tag"; then
  echo "Deployed $new_tag to $environment (was: ${previous_tag:-nothing})"
  exit 0
fi

echo "Release $new_tag failed. API logs:"
TAG="$new_tag" docker compose logs --tail 30 api || true

if [[ -z "$previous_tag" || "$previous_tag" == "$new_tag" ]]; then
  echo "No earlier release to roll back to"
elif release "$previous_tag"; then
  echo "Rolled back $environment to $previous_tag"
else
  echo "ROLLBACK FAILED: $environment needs fixing by hand"
fi
exit 1
