#!/usr/bin/env bash
# INF-12 step 3: cert-manager, the Let's Encrypt ClusterIssuers, and the cluster Traefik settings.
# Usage: echo "<acme email>" | sudo bash 03-cert-manager.sh <cert-manager version, e.g. v1.19.1> <deploy dir>
#   <deploy dir> is a copy of the repository's deploy/ folder on the VM.
# Safe to run again (kubectl apply).
# Undo: k3s kubectl delete -f <same cert-manager.yaml URL>; k3s kubectl delete -f <deploy dir>/cluster/
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run with sudo" >&2; exit 1; }
version=${1:?cert-manager version}; dir=${2:?deploy dir}
read -r email
[[ "$email" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || { echo "an email address is expected on stdin" >&2; exit 1; }
k() { k3s kubectl "$@"; }

k apply --server-side -f "https://github.com/cert-manager/cert-manager/releases/download/${version}/cert-manager.yaml" >/dev/null
for d in cert-manager cert-manager-cainjector cert-manager-webhook; do
  k -n cert-manager rollout status "deploy/$d" --timeout=300s
done
# The webhook may need a moment after rollout before it accepts ClusterIssuers.
for i in $(seq 1 12); do
  if sed "s/__ACME_EMAIL__/${email}/" "$dir/cluster/cluster-issuers.yaml" | k apply -f -; then break; fi
  [ "$i" -eq 12 ] && exit 1; sleep 10
done
k apply -f "$dir/cluster/traefik-config.yaml"
k get clusterissuer
