#!/usr/bin/env bash
# INF-12 step 5: the `deploy` Linux account for GitHub Actions (no sudo, laplap namespace only).
# Usage: sudo bash 05-deploy-user.sh < <deploy public key file>
# - authorized_keys gets only the given key, with `restrict` (no forwarding, no pty).
# - ~deploy/.kube/config uses the laplap/deployer ServiceAccount token: laplap rights only.
# Safe to run again. Undo: sudo userdel -r deploy
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run with sudo" >&2; exit 1; }
read -r pubkey
[[ "$pubkey" =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+(\ .*)?$ ]] || { echo "an ssh-ed25519 public key is expected on stdin" >&2; exit 1; }

if ! id deploy >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" deploy >/dev/null
fi
passwd -l deploy >/dev/null
for g in sudo admin wheel adm; do gpasswd -d deploy "$g" >/dev/null 2>&1 || true; done
home=$(getent passwd deploy | cut -d: -f6)

install -d -m 700 -o deploy -g deploy "$home/.ssh" "$home/.kube"
printf 'restrict %s\n' "$pubkey" > "$home/.ssh/authorized_keys"
chown deploy:deploy "$home/.ssh/authorized_keys"; chmod 600 "$home/.ssh/authorized_keys"

k() { k3s kubectl "$@"; }
for _ in $(seq 1 30); do
  token=$(k -n laplap get secret deployer-token -o jsonpath='{.data.token}' 2>/dev/null | base64 -d || true)
  [ -n "$token" ] && break; sleep 2
done
[ -n "${token:-}" ] || { echo "deployer token not ready (run 04-namespace.sh first)" >&2; exit 1; }
ca=$(k -n laplap get secret deployer-token -o jsonpath='{.data.ca\.crt}')

umask 077
cat > "$home/.kube/config" <<KUBECONFIG
apiVersion: v1
kind: Config
clusters:
  - name: k3s
    cluster:
      server: https://127.0.0.1:6443
      certificate-authority-data: ${ca}
users:
  - name: laplap-deployer
    user:
      token: ${token}
contexts:
  - name: laplap
    context:
      cluster: k3s
      namespace: laplap
      user: laplap-deployer
current-context: laplap
KUBECONFIG
chown deploy:deploy "$home/.kube/config"; chmod 600 "$home/.kube/config"
unset token

# k3s's kubectl prefers /etc/rancher/k3s/k3s.yaml (root only) unless KUBECONFIG is set. bash reads
# ~/.bashrc for SSH commands too, so set it there, above Ubuntu's "not interactive → return" line.
line='export KUBECONFIG="$HOME/.kube/config"'
touch "$home/.bashrc"
if ! grep -qxF "$line" "$home/.bashrc"; then
  { echo "$line"; cat "$home/.bashrc"; } > "$home/.bashrc.new" && mv "$home/.bashrc.new" "$home/.bashrc"
fi
chown deploy:deploy "$home/.bashrc"

echo "deploy account ready; groups: $(id -nG deploy)"
sudo -u deploy -H env KUBECONFIG="$home/.kube/config" kubectl auth can-i patch deployments -n laplap
sudo -u deploy -H env KUBECONFIG="$home/.kube/config" kubectl auth can-i get secrets -n laplap || true
sudo -u deploy -H env KUBECONFIG="$home/.kube/config" kubectl auth can-i get pods -n kube-system || true
