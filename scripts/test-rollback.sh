#!/usr/bin/env bash
# Proves that deploying, monitoring and rolling back work. On a temporary Kubernetes
# cluster it deploys a good release, then one whose API never answers, and checks
# that the good one is back with its data. Deletes the cluster afterwards.
# Usage: scripts/test-rollback.sh
# Needs kind, kubectl, and the images from "docker compose build".
set -euo pipefail
cd "$(dirname "$0")/.."

cluster=ledgerline-test
url=http://localhost:8081/api/v1/transactions
export IMAGE_PREFIX=ledgerline
KUBECONFIG=$(mktemp) # a separate file, so your own kubectl settings stay as they are
export KUBECONFIG
trap 'kubectl get pods -A || true; kind delete cluster --name "$cluster"; rm -f "$KUBECONFIG"' EXIT

docker tag ledgerline-api:local ledgerline-api:good
docker tag ledgerline-web:local ledgerline-web:good
docker tag ledgerline-web:local ledgerline-web:bad
printf 'FROM ledgerline-api:local\nCMD ["node", "-e", "setInterval(() => {}, 1000)"]\n' | docker build -q -t ledgerline-api:bad - >/dev/null

kind create cluster --name "$cluster" --config k8s/kind.yaml --wait 120s
kind load docker-image --name "$cluster" ledgerline-{api,web}:{good,bad}

scripts/deploy.sh staging good
curl -fsS -X POST -H 'Content-Type: application/json' -d '{"text":"Keep me","amount":1}' "$url" >/dev/null

[[ "$(curl -fsS http://localhost:8081/api/v1/system)" == *'"app":"mongo"'* ]] ||
  { echo "FAIL: the Walkthrough page cannot list the pods"; exit 1; }

echo "--- starting the monitoring"
scripts/deploy-monitoring.sh

echo "--- deploying a broken release on purpose"
if ROLLOUT_TIMEOUT=60s scripts/deploy.sh staging bad; then
  echo "FAIL: the broken release was accepted"; exit 1
fi

for app in api web; do
  image=$(kubectl -n staging get deployment "$app" -o jsonpath='{.spec.template.spec.containers[0].image}')
  [[ "$image" == "ledgerline-$app:good" ]] || { echo "FAIL: running $image"; exit 1; }
done
[[ "$(curl -fsS "$url")" == *"Keep me"* ]] || { echo "FAIL: data was lost"; exit 1; }
echo "PASS: rolled back to the good release and kept the data"
