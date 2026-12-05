#!/usr/bin/env bash
# INF-12 step 7: Secrets of the laplap namespace (INF-05, INF-09). Values arrive on stdin as KEY=VALUE
# lines and are never printed; only key names are shown.
#   laplap-app:  DB_URL DB_USERNAME DB_PASSWORD REDIS_HOST REDIS_PORT REDIS_PASSWORD
#                S3_ENDPOINT S3_REGION S3_ACCESS_KEY S3_SECRET_KEY S3_BUCKET APP_DOMAIN
#   ghcr-pull:   GHCR_USER GHCR_TOKEN (read:packages token) → docker-registry Secret for ghcr.io
# Usage: sudo bash 07-secrets.sh < <values file>
# Safe to run again (replaces the Secrets). Undo: sudo k3s kubectl -n laplap delete secret laplap-app ghcr-pull
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run with sudo" >&2; exit 1; }
APP_KEYS=(DB_URL DB_USERNAME DB_PASSWORD REDIS_HOST REDIS_PORT REDIS_PASSWORD
          S3_ENDPOINT S3_REGION S3_ACCESS_KEY S3_SECRET_KEY S3_BUCKET APP_DOMAIN)
declare -A v
while IFS= read -r line; do
  [[ -z "$line" || "$line" == \#* ]] && continue
  v["${line%%=*}"]="${line#*=}"
done
for key in "${APP_KEYS[@]}" GHCR_USER GHCR_TOKEN; do
  [ -n "${v[$key]:-}" ] || { echo "missing $key on stdin" >&2; exit 1; }
done

work=$(mktemp -d); chmod 700 "$work"; trap 'rm -rf "$work"' EXIT
for key in "${APP_KEYS[@]}"; do printf '%s=%s\n' "$key" "${v[$key]}"; done > "$work/app.env"
auth=$(printf '%s:%s' "${v[GHCR_USER]}" "${v[GHCR_TOKEN]}" | base64 -w0)
printf '{"auths":{"ghcr.io":{"auth":"%s"}}}' "$auth" > "$work/dockerconfig.json"
unset auth

k() { k3s kubectl "$@"; }
k -n laplap create secret generic laplap-app --from-env-file="$work/app.env" \
  --dry-run=client -o yaml | k apply -f - >/dev/null
k -n laplap create secret generic ghcr-pull --type=kubernetes.io/dockerconfigjson \
  --from-file=.dockerconfigjson="$work/dockerconfig.json" --dry-run=client -o yaml | k apply -f - >/dev/null

echo "laplap-app keys: $(k -n laplap get secret laplap-app -o go-template='{{range $k, $_ := .data}}{{$k}} {{end}}')"
echo "ghcr-pull type:  $(k -n laplap get secret ghcr-pull -o jsonpath='{.type}')"
