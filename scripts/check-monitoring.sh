#!/usr/bin/env bash
# Checks that Prometheus is collecting the API's metrics and Grafana can show them.
# Usage: scripts/check-monitoring.sh   (Prometheus on port 9090, Grafana on 3001)
set -euo pipefail

prometheus="${PROMETHEUS_URL:-http://localhost:9090}"
grafana="${GRAFANA_URL:-http://localhost:3001}"

check() { # name, url, text the reply must contain
  local body=""
  for _ in $(seq 1 30); do
    if body=$(curl -fsS -m 5 "$2" 2>&1) && [[ "$body" == *"$3"* ]]; then
      echo "ok    $1"
      return 0
    fi
    sleep 2
  done
  echo "FAIL  $1: ${body:0:300}"
  return 1
}

check "Prometheus can reach the API" "$prometheus/api/v1/query?query=up%7Bjob%3D%22api%22%7D%3D%3D1" '"environment"'
check "Prometheus loaded the alerts" "$prometheus/api/v1/rules" '"ApiDown"'
check "Grafana has the dashboard" "$grafana/api/dashboards/uid/ledgerline" '"Requests per second by status"'
check "Grafana can query Prometheus" "$grafana/api/datasources/proxy/uid/prometheus/api/v1/query?query=up" '"success"'
