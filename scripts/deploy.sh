#!/usr/bin/env bash
# Deploys one image tag to Kubernetes and checks it. If the new release is
# unhealthy, puts the previous one back and exits with an error.
# Usage: IMAGE_PREFIX=ghcr.io/owner/ledgerline scripts/deploy.sh <staging|production> <tag>
# It deploys to whichever cluster kubectl is using.
set -euo pipefail
cd "$(dirname "$0")/.."

environment="${1:?Usage: deploy.sh <staging|production> <tag>}"
tag="${2:?Usage: deploy.sh <staging|production> <tag>}"
: "${IMAGE_PREFIX:?Set IMAGE_PREFIX, for example ghcr.io/owner/ledgerline}"

case "$environment" in
  staging) url="${APP_URL:-http://localhost:8081}" ;;
  production) url="${APP_URL:-http://localhost:8080}" ;;
  *) echo "Unknown environment: $environment"; exit 2 ;;
esac

k() { kubectl -n "$environment" "$@"; }

# Kubernetes numbers every release of a deployment. Empty if there is none yet.
revision() {
  k get deployment "$1" --ignore-not-found \
    -o jsonpath='{.metadata.annotations.deployment\.kubernetes\.io/revision}'
}

# The files in k8s/ name the images ledgerline-api:local and ledgerline-web:local.
# Swap in the real registry and tag, then apply.
apply() {
  kubectl kustomize "k8s/overlays/$environment" |
    sed -E "s#image: ledgerline-(api|web):local#image: $IMAGE_PREFIX-\1:$tag#" |
    kubectl apply -f -
}

undo() {
  k rollout undo deployment/api --to-revision="$api_before" &&
    k rollout undo deployment/web --to-revision="$web_before"
}

healthy() {
  local timeout="${ROLLOUT_TIMEOUT:-180s}"
  k rollout status statefulset/mongo --timeout="$timeout" &&
    k rollout status deployment/api --timeout="$timeout" &&
    k rollout status deployment/web --timeout="$timeout" &&
    scripts/smoke-test.sh "$url"
}

api_before=$(revision api)
web_before=$(revision web)

echo "Releasing $tag to $environment"
if apply && healthy; then
  echo "Deployed $tag to $environment"
  exit 0
fi

echo "Release $tag failed"
k get pods || true
k logs --selector app=api --tail 30 --prefix || true

if [[ -z "$api_before" || -z "$web_before" ]]; then
  echo "No earlier release to roll back to"
elif undo && healthy; then
  echo "Rolled back $environment to the previous release"
else
  echo "ROLLBACK FAILED: $environment needs fixing by hand"
fi
exit 1
