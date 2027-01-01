#!/usr/bin/env bash
# Puts a database backup back. This replaces the transactions that are there now.
# Run it on the AWS server, as root. The server may add backups but not read them, so
# first make a temporary link on a laptop that is signed in to AWS:
#   aws s3 ls s3://BUCKET/backups/production/
#   aws s3 presign s3://BUCKET/backups/production/FILE --expires-in 600
# Usage: scripts/restore-backup.sh <staging|production> '<link>'
set -euo pipefail

environment="${1:?Usage: restore-backup.sh <staging|production> '<link>'}"
link="${2:?Usage: restore-backup.sh <staging|production> '<link>'}"

file=$(mktemp)
trap 'rm -f "$file"' EXIT

# Download all of it first, so a bad link cannot leave the database half restored
curl -fsS "$link" -o "$file"
kubectl -n "$environment" exec -i mongo-0 -- mongorestore --gzip --archive --drop < "$file"
echo "Restored the backup into $environment"
