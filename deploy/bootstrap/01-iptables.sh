#!/usr/bin/env bash
# INF-12 step 1: Oracle Ubuntu images ship iptables rules that REJECT forwarded packets and most input,
# which breaks pod networking. Allow 80/443 and the k3s pod/service networks, drop the FORWARD reject.
# Safe to run again. Edits the saved rules file (not `netfilter-persistent save`, which would also save
# the k3s chains) and the live rules. Backup: /etc/iptables/rules.v4.bak-<time>.
# Undo: sudo iptables-restore < <backup> && sudo cp <backup> /etc/iptables/rules.v4
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run with sudo" >&2; exit 1; }
RULES=/etc/iptables/rules.v4
[ -f "$RULES" ] || { echo "$RULES not found; check the firewall by hand" >&2; exit 1; }

ALLOW=(
  "-A INPUT -p tcp -m state --state NEW -m tcp --dport 80 -j ACCEPT"
  "-A INPUT -p tcp -m state --state NEW -m tcp --dport 443 -j ACCEPT"
  "-A INPUT -s 10.42.0.0/16 -j ACCEPT"
  "-A INPUT -s 10.43.0.0/16 -j ACCEPT"
)
FWD_REJECT="-A FORWARD -j REJECT --reject-with icmp-host-prohibited"
INPUT_REJECT="-A INPUT -j REJECT --reject-with icmp-host-prohibited"

changed=false
needs_file_change() {
  for rule in "${ALLOW[@]}"; do grep -qxF -- "$rule" "$RULES" || return 0; done
  grep -qxF -- "$FWD_REJECT" "$RULES" && return 0
  return 1
}
if needs_file_change; then
  backup="$RULES.bak-$(date -u +%Y%m%dT%H%M%SZ)"
  cp -p "$RULES" "$backup"
  echo "backup: $backup"
  grep -qxF -- "$INPUT_REJECT" "$RULES" || { echo "expected INPUT REJECT rule not found in $RULES; stopping" >&2; exit 1; }
  tmp=$(mktemp)
  awk -v reject="$INPUT_REJECT" -v fwd="$FWD_REJECT" \
      -v a1="${ALLOW[0]}" -v a2="${ALLOW[1]}" -v a3="${ALLOW[2]}" -v a4="${ALLOW[3]}" '
    BEGIN { n = split(a1 "\n" a2 "\n" a3 "\n" a4, allow, "\n") }
    { have[$0] = 1; lines[NR] = $0 }
    END {
      for (i = 1; i <= NR; i++) {
        if (lines[i] == fwd) continue
        if (lines[i] == reject) for (k = 1; k <= n; k++) if (!(allow[k] in have)) print allow[k]
        print lines[i]
      }
    }' "$RULES" > "$tmp"
  cat "$tmp" > "$RULES"; rm -f "$tmp"
  changed=true
fi

# Live rules: insert each ACCEPT right before the INPUT REJECT, remove the FORWARD REJECT.
for rule in "${ALLOW[@]}"; do
  spec=${rule#-A INPUT }
  # shellcheck disable=SC2086
  if ! iptables -C INPUT $spec 2>/dev/null; then
    pos=$(iptables -L INPUT --line-numbers -n | awk '$2 == "REJECT" { print $1; exit }')
    # shellcheck disable=SC2086
    if [ -n "$pos" ]; then iptables -I INPUT "$pos" $spec; else iptables -A INPUT $spec; fi
    changed=true
  fi
done
if iptables -C FORWARD -j REJECT --reject-with icmp-host-prohibited 2>/dev/null; then
  iptables -D FORWARD -j REJECT --reject-with icmp-host-prohibited
  changed=true
fi

$changed && echo "iptables updated" || echo "iptables already in place"
iptables -S INPUT | grep -E -- '--dport (80|443)|10\.4[23]\.|REJECT' || true
iptables -S FORWARD | grep REJECT || echo "FORWARD: no REJECT rule"
