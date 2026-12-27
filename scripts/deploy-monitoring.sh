#!/usr/bin/env bash
# Starts or updates Prometheus and Grafana in Kubernetes, then checks them.
set -euo pipefail
cd "$(dirname "$0")/.."

kubectl apply -k monitoring
for app in prometheus grafana; do
  kubectl -n monitoring rollout status "deployment/$app" --timeout=180s
done
scripts/check-monitoring.sh
