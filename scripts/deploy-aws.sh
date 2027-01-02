#!/usr/bin/env bash
# Deploys one image tag on the AWS server. It asks AWS Systems Manager to run
# scripts/deploy.sh there, waits, and shows what it printed. deploy.sh does the
# checking and the rollback, the same as everywhere else.
# Usage: IMAGE_PREFIX=ghcr.io/owner/ledgerline INSTANCE_ID=i-... scripts/deploy-aws.sh <staging|production> <commit>
set -euo pipefail

environment="${1:?Usage: deploy-aws.sh <staging|production> <commit>}"
commit="${2:?Usage: deploy-aws.sh <staging|production> <commit>}"
: "${IMAGE_PREFIX:?Set IMAGE_PREFIX, for example ghcr.io/owner/ledgerline}"
: "${INSTANCE_ID:?Set INSTANCE_ID, from terraform output}"
: "${S3_BUCKET:=}" # from terraform output too. Empty means no receipts and no backups.

case "$environment" in
  staging) port=30081 ;;
  production) port=30080 ;;
  *) echo "Unknown environment: $environment"; exit 2 ;;
esac

# What the server runs. \$ip is worked out there, the rest is filled in here.
on_server="set -e
cloud-init status --wait >/dev/null || true
export HOME=/root KUBECONFIG=/etc/rancher/k3s/k3s.yaml IMAGE_PREFIX=$IMAGE_PREFIX
export S3_BUCKET=$S3_BUCKET AWS_REGION=${AWS_REGION:-} INSTANCE_ID=$INSTANCE_ID
ip=\$(hostname -I | cut -d' ' -f1)
export APP_URL=http://\$ip:$port PROMETHEUS_URL=http://\$ip:30090 GRAFANA_URL=http://\$ip:30030
cd /opt/ledgerline
git fetch -q origin $commit
git checkout -qf $commit
scripts/deploy.sh $environment $commit
scripts/deploy-monitoring.sh"

id=$(aws ssm send-command \
  --instance-ids "$INSTANCE_ID" \
  --document-name AWS-RunShellScript \
  --comment "Deploy $environment" \
  --parameters "$(jq -n --arg script "$on_server" '{commands: [$script], executionTimeout: ["1200"]}')" \
  --query Command.CommandId --output text)
echo "Sent to $INSTANCE_ID, command $id"

result() { aws ssm get-command-invocation --command-id "$id" --instance-id "$INSTANCE_ID" --query "$1" --output text; }

status=Pending
while [[ "$status" =~ ^(Pending|InProgress|Delayed)$ ]]; do
  sleep 5
  status=$(result Status || echo Pending) # not found for the first second or two
done

result StandardOutputContent
result StandardErrorContent
echo "Status on the server: $status"
[[ "$status" == Success ]]
