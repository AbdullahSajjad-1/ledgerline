#!/usr/bin/env bash
# Runs once, as root, the first time the AWS server starts.
# k3s brings what the project needs: an ingress controller (Traefik), the metrics
# server for autoscaling, and storage for MongoDB.
set -euxo pipefail

apt-get update
apt-get install -y curl git

curl -fsSL --retry 5 https://get.k3s.io -o /tmp/install-k3s.sh
INSTALL_K3S_VERSION=v1.37.4+k3s1 sh /tmp/install-k3s.sh

# Each deploy checks out its own commit here
git clone https://github.com/AbdullahSajjad-1/ledgerline.git /opt/ledgerline
