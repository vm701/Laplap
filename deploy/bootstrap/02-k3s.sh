#!/usr/bin/env bash
# INF-12 step 2: install k3s (single node, bundled Traefik). Safe to run again: skips if installed.
# Usage: sudo bash 02-k3s.sh [k3s version, e.g. v1.34.2+k3s1; default: stable channel]
# The API server (6443) stays closed to the outside: the OCI security list and iptables do not open it.
# Undo: sudo /usr/local/bin/k3s-uninstall.sh   (removes the whole cluster)
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run with sudo" >&2; exit 1; }
if command -v k3s >/dev/null 2>&1 && systemctl is-active --quiet k3s; then
  echo "k3s already running: $(k3s --version | head -1)"
else
  version=${1:-}
  curl -sfL https://get.k3s.io -o /tmp/k3s-install.sh
  INSTALL_K3S_VERSION="$version" INSTALL_K3S_EXEC="server --write-kubeconfig-mode 600" sh /tmp/k3s-install.sh
  rm -f /tmp/k3s-install.sh
fi
# Right after install the node may not be registered yet; wait for it to appear, then for Ready.
for _ in $(seq 1 60); do [ -n "$(k3s kubectl get nodes -o name 2>/dev/null)" ] && break; sleep 3; done
k3s kubectl wait --for=condition=Ready node --all --timeout=180s
k3s kubectl -n kube-system rollout status deploy/coredns --timeout=180s
echo "waiting for Traefik"
for _ in $(seq 1 60); do k3s kubectl -n kube-system get deploy traefik >/dev/null 2>&1 && break; sleep 5; done
k3s kubectl -n kube-system rollout status deploy/traefik --timeout=300s
k3s kubectl get nodes -o wide
