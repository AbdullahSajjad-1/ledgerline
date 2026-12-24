#!/usr/bin/env bash
# Checks a running release. Read-only, so it is safe on production.
# Usage: scripts/smoke-test.sh http://localhost:8080
set -euo pipefail

url="${1:?Usage: smoke-test.sh <base url>}"

check() { # path, text the reply must contain
  local body=""
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if body=$(curl -fsS -m 5 "$url$1" 2>&1) && [[ "$body" == *"$2"* ]]; then
      echo "ok    $1"
      return 0
    fi
    sleep 1
  done
  echo "FAIL  $1: ${body:0:200}"
  return 1
}

check /health '"status":"ok"'
check /ready '"status":"ready"'
check /api/v1/transactions '"success":true'
check / '<div id="root">'
