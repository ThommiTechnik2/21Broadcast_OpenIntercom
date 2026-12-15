#!/usr/bin/env bash
# Installiert den GreenLine-Server als Dienst auf AlmaLinux 10 (auch RHEL 10 und
# Rocky 10). Noch einmal ausführen aktualisiert ihn, zum Beispiel nach git pull.
#
#   ./server/linux/install-alma.sh
#   ./server/linux/install-alma.sh /pfad/zu/intercom-state.json
#
# Mit einer Datei übernimmt das Skript deren Konfiguration. Eine vorhandene
# Konfiguration wird vorher gesichert.
set -euo pipefail

BIN=/opt/greenline/bin/server
DATA=/var/lib/greenline
ENV_FILE=/etc/greenline/server.env
SERVICE=greenline-server
PORTS=(40000/udp 40001/tcp 40002/tcp)

fail() { echo "Fehler: $*" >&2; exit 1; }
step() { echo; echo "== $*"; }

IMPORT=""
[ $# -le 1 ] || fail "Höchstens eine Konfigurationsdatei angeben."
if [ $# -eq 1 ]; then
  IMPORT="$(realpath -e -- "$1" 2>/dev/null)" || fail "$1 gibt es nicht."
fi
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE/../.."

[ "$(id -u)" -ne 0 ] || fail "Bitte als normaler Benutzer starten. Das Skript fragt selbst nach sudo."
command -v dnf >/dev/null || fail "Dieses Skript ist für AlmaLinux gedacht (dnf fehlt)."
. /etc/os-release
[ "${VERSION_ID%%.*}" = 10 ] || echo "Hinweis: getestet nur mit AlmaLinux 10, hier läuft ${PRETTY_NAME:-unbekannt}."
sudo true || fail "Ohne sudo-Rechte geht es nicht."

if ! systemctl is-active --quiet "$SERVICE" && (exec 3<>/dev/tcp/127.0.0.1/40002) 2>/dev/null; then
  fail "Port 40002 ist belegt. Läuft schon ein Server von Hand? Zuerst beenden (greenline-stop.sh oder Ctrl+C)."
fi

step "Pakete zum Bauen installieren"
sudo dnf install -y gcc gcc-c++ make cmake pkgconf-pkg-config opus-devel cargo python3 avahi avahi-tools

if [ -n "$IMPORT" ]; then
  python3 - "$IMPORT" <<'PY' || fail "$IMPORT ist keine GreenLine-Konfiguration."
import json, sys
state = json.load(open(sys.argv[1], encoding="utf-8"))
sys.exit(not (isinstance(state, dict) and isinstance(state.get("channels"), list)))
PY
fi

step "Server bauen (beim ersten Mal dauert das ein paar Minuten)"
cargo build --release --locked -p server --bin server
BUILT="${CARGO_TARGET_DIR:-target}/release/server"
"$BUILT" --help >/dev/null || fail "Der gebaute Server startet nicht."

step "Server und Dienst einrichten"
getent passwd greenline >/dev/null ||
  sudo useradd --system --user-group --home-dir "$DATA" --no-create-home --shell /sbin/nologin greenline
sudo install -d -m 0755 /opt/greenline /opt/greenline/bin
sudo install -d -m 0750 /etc/greenline
sudo install -d -m 0750 -o greenline -g greenline "$DATA"
[ ! -f "$BIN" ] || sudo cp -pf "$BIN" "$BIN.vorher"
# Erst daneben ablegen, dann tauschen: Der laufende Server bleibt so unberührt.
sudo install -m 0755 "$BUILT" "$BIN.neu"
sudo mv -f "$BIN.neu" "$BIN"
sudo test -f "$ENV_FILE" || sudo install -m 0600 "$HERE/server.env" "$ENV_FILE"
sudo install -m 0644 "$HERE/$SERVICE.service" "/etc/systemd/system/$SERVICE.service"
# SELinux: Dateien bekommen die Kennzeichnung, die zu ihrem Ort gehört.
if command -v restorecon >/dev/null; then
  sudo restorecon -RF /opt/greenline /etc/greenline "$DATA" "/etc/systemd/system/$SERVICE.service" \
    /etc/avahi/services/greenline.service
fi
sudo install -d -m 0755 /etc/avahi/services
sudo install -m 0644 "$HERE/greenline.avahi.service" /etc/avahi/services/greenline.service
sudo systemctl daemon-reload

if [ -n "$IMPORT" ]; then
  step "Konfiguration übernehmen"
  sudo systemctl stop "$SERVICE" 2>/dev/null || true
  if sudo test -f "$DATA/intercom-state.json"; then
    backup="$DATA/intercom-state.$(date +%Y%m%d-%H%M%S).json"
    sudo cp -p "$DATA/intercom-state.json" "$backup"
    echo "Bisherige Konfiguration gesichert: $backup"
  fi
  sudo install -m 0640 -o greenline -g greenline "$IMPORT" "$DATA/intercom-state.json"
fi

step "Firewall"
if sudo systemctl is-active --quiet firewalld; then
  for port in "${PORTS[@]}"; do sudo firewall-cmd --quiet --permanent --add-port="$port"; done
  sudo firewall-cmd --quiet --permanent --add-service=mdns
  sudo firewall-cmd --quiet --reload
  echo "Offen: ${PORTS[*]} und mDNS, damit Geräte den Server finden."
else
  echo "firewalld läuft nicht, es wurde nichts geändert."
fi

step "Starten"
sudo systemctl enable --quiet --now avahi-daemon ||
  echo "Hinweis: avahi startet nicht. Geräte finden den Server dann nur über seine Adresse."
sudo systemctl enable --quiet "$SERVICE"
sudo systemctl restart "$SERVICE"
ready=""
for _ in $(seq 1 50); do
  if (exec 3<>/dev/tcp/127.0.0.1/40002) 2>/dev/null; then ready=1; break; fi
  sleep 0.2
done
if [ -z "$ready" ] || ! sudo systemctl is-active --quiet "$SERVICE"; then
  sudo journalctl -u "$SERVICE" -n 20 --no-pager || true
  fail "Der Server ist nicht gestartet. Läuft auf den Ports 40000 bis 40002 schon etwas?"
fi

address="$(hostname -I 2>/dev/null | awk '{print $1}')"
cat <<EOF

Fertig. Der Server läuft und startet beim Einschalten von selbst.

  Admin:           http://${address:-127.0.0.1}:40002/admin/
  Status:          systemctl status $SERVICE
  Protokoll:       journalctl -u $SERVICE -f
  Neu starten:     sudo systemctl restart $SERVICE
  Konfiguration:   $DATA/intercom-state.json
  Einstellungen:   $ENV_FILE (dort auch das Admin-Kennwort)
EOF
