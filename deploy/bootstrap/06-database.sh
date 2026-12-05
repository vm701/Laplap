#!/usr/bin/env bash
# INF-12 step 6: the laplap database and the laplap_app account on the shared HeatWave MySQL (INF-05).
# HeatWave has only a VCN private address, so this runs on the VM. Values arrive on stdin as KEY=VALUE
# lines and are never put on a command line:
#   MYSQL_HOST, ADMIN_USER, ADMIN_PASSWORD, APP_PASSWORD (24+ characters from A-Z a-z 0-9 - _ . ~, with each kind present; HeatWave's password policy)
# Usage: sudo bash 06-database.sh < <values file>
# Safe to run again: the database is created if missing; the account is created if missing and its
# password is set to APP_PASSWORD.
# Undo (only while the database is still empty): DROP USER 'laplap_app'@'10.0.0.%'; DROP DATABASE laplap;
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "run with sudo" >&2; exit 1; }
declare -A v
while IFS= read -r line; do
  [[ -z "$line" || "$line" == \#* ]] && continue
  v["${line%%=*}"]="${line#*=}"
done
for key in MYSQL_HOST ADMIN_USER ADMIN_PASSWORD APP_PASSWORD; do
  [ -n "${v[$key]:-}" ] || { echo "missing $key on stdin" >&2; exit 1; }
done
[[ "${v[APP_PASSWORD]}" =~ ^[A-Za-z0-9._~-]{24,}$ && "${v[APP_PASSWORD]}" =~ [A-Z] && "${v[APP_PASSWORD]}" =~ [a-z] && "${v[APP_PASSWORD]}" =~ [0-9] && "${v[APP_PASSWORD]}" =~ [._~-] ]] \
  || { echo "APP_PASSWORD must be 24+ of A-Z a-z 0-9 - _ . ~ with each kind present" >&2; exit 1; }
[[ "${v[MYSQL_HOST]}" =~ ^[A-Za-z0-9.-]+$ ]] || { echo "MYSQL_HOST looks wrong" >&2; exit 1; }
for key in ADMIN_USER ADMIN_PASSWORD; do
  [[ "${v[$key]}" != *[\"\\]* ]] || { echo "$key contains \" or \; set it by hand" >&2; exit 1; }
done

if ! command -v mysql >/dev/null 2>&1; then
  echo "installing mysql-client"
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq mysql-client >/dev/null
fi

work=$(mktemp -d); chmod 700 "$work"; trap 'rm -rf "$work"' EXIT
printf '[client]\nhost="%s"\nport=3306\nuser="%s"\npassword="%s"\n' \
  "${v[MYSQL_HOST]}" "${v[ADMIN_USER]}" "${v[ADMIN_PASSWORD]}" > "$work/admin.cnf"
printf '[client]\nhost="%s"\nport=3306\nuser="laplap_app"\npassword="%s"\ndatabase=laplap\n' \
  "${v[MYSQL_HOST]}" "${v[APP_PASSWORD]}" > "$work/app.cnf"

mysql --defaults-extra-file="$work/admin.cnf" --batch <<SQL
CREATE DATABASE IF NOT EXISTS laplap CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS 'laplap_app'@'10.0.0.%' IDENTIFIED BY '${v[APP_PASSWORD]}';
ALTER USER 'laplap_app'@'10.0.0.%' IDENTIFIED BY '${v[APP_PASSWORD]}';
GRANT ALL PRIVILEGES ON laplap.* TO 'laplap_app'@'10.0.0.%';
SQL
echo "database and account ready; checking as laplap_app:"
mysql --defaults-extra-file="$work/app.cnf" --batch --skip-column-names \
  -e "SELECT CONCAT('connected as ', CURRENT_USER(), ', server ', VERSION()); SHOW GRANTS;"
