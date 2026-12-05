#!/usr/bin/env bash
# INF-12 step 4: laplap namespace with ResourceQuota, LimitRange, NetworkPolicy and deploy RBAC.
# Usage: sudo bash 04-namespace.sh <deploy dir>
# Safe to run again. Undo: sudo k3s kubectl delete ns laplap   (deletes everything in it)
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run with sudo" >&2; exit 1; }
dir=${1:?deploy dir}
k3s kubectl apply -f "$dir/bootstrap/namespace.yaml"
k3s kubectl -n laplap get resourcequota,limitrange,networkpolicy,serviceaccount,role,rolebinding
