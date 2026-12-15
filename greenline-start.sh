#!/usr/bin/env bash
# Startet den GreenLine-Server und alle Sprechstellen dieses Rechners.
#
#   ./greenline-start.sh          Server und die Sprechstellen, die schon an diesem Rechner laufen
#   ./greenline-start.sh 1 2      Server und nur die Sprechstellen 1 und 2
#   ./greenline-start.sh server   nur der Server
#
# Beenden mit ./greenline-stop.sh
set -euo pipefail
cd "$(dirname "$0")"

STATE=intercom-state.json
RUN=target/greenline
mkdir -p "$RUN"

if ls "$RUN"/*.pid >/dev/null 2>&1; then
  for file in "$RUN"/*.pid; do
    if kill -0 "$(cat "$file")" 2>/dev/null; then
      echo "GreenLine läuft schon. Zuerst beenden mit greenline-stop."
      exit 1
    fi
  done
  rm -f "$RUN"/*.pid
fi
if (exec 3<>/dev/tcp/127.0.0.1/40002) 2>/dev/null; then
  echo "Port 40002 ist belegt. Läuft der Server noch in einem anderen Terminal?"
  echo "Dort mit Ctrl+C beenden, dann noch einmal starten."
  exit 1
fi
command -v cargo >/dev/null || PATH="$HOME/.cargo/bin:$PATH"
command -v cargo >/dev/null || { echo "Rust (cargo) fehlt."; exit 1; }

# Eine Zeile pro Sprechstelle: ID, Geräte-UID, Name. Handys, Raspberry Pi und
# Beltpacks starten selbst und fehlen deshalb hier. Sprechstellen ohne Gerät
# starten nur, wenn ihre Nummer angegeben ist.
stations() {
  [ -f "$STATE" ] || return 0
  python3 - "$STATE" "$@" <<'PY'
import json, sys
state = json.load(open(sys.argv[1], encoding="utf-8"))
wanted = {int(arg) for arg in sys.argv[2:]}
devices = {d["user_id"]: d for d in state.get("devices", [])}
for client in state.get("clients", []):
    user_id = client["user_id"]
    device = devices.get(user_id, {})
    kind = device.get("capabilities", {}).get("client_kind", "desktop")
    if client.get("role", "client") != "client" or kind not in ("desktop", "unknown"):
        continue
    if wanted and user_id not in wanted:
        continue
    if not wanted and not device:
        continue
    uid = device.get("client_uid") or client.get("client_uid") or "-"
    print(user_id, uid, client.get("name") or f"Sprechstelle {user_id}", sep="\t")
PY
}

if [ "${1:-}" = server ]; then
  LIST=""
else
  case "$*" in *[!0-9\ ]*) echo "Bitte nur Nummern von Sprechstellen angeben."; exit 1 ;; esac
  command -v python3 >/dev/null || { echo "python3 fehlt."; exit 1; }
  LIST="$(stations "$@")"
  [ -n "$LIST" ] || echo "Keine passende Sprechstelle gefunden, es startet nur der Server. Eine bestimmte startest Du mit ihrer Nummer, z. B. ./greenline-start.sh 1"
fi

echo "Programme bauen (beim ersten Mal dauert das ein paar Minuten) …"
cargo build -q -p server -p desktop

# launch <Name> <Programm> <Argumente …>
launch() {
  local name=$1
  shift
  NO_COLOR=1 nohup "$@" >"$RUN/$name.log" 2>&1 </dev/null &
  echo $! >"$RUN/$name.pid"
}

# wait_for <Name> <Text>: wartet, bis der Text im Protokoll steht.
wait_for() {
  local _
  for _ in $(seq 1 50); do
    grep -q "$2" "$RUN/$1.log" 2>/dev/null && return 0
    kill -0 "$(cat "$RUN/$1.pid")" 2>/dev/null || break
    sleep 0.2
  done
  echo "$1 ist nicht gestartet. Letzte Meldungen:"
  tail -5 "$RUN/$1.log"
  return 1
}

open_page() {
  if command -v open >/dev/null; then open "$1"; else xdg-open "$1" >/dev/null 2>&1 || true; fi
}

launch server target/debug/server
for _ in $(seq 1 50); do
  (exec 3<>/dev/tcp/127.0.0.1/40002) 2>/dev/null && break
  sleep 0.2
done
if ! (exec 3<>/dev/tcp/127.0.0.1/40002) 2>/dev/null; then
  echo "Der Server ist nicht gestartet. Letzte Meldungen:"
  tail -5 "$RUN/server.log"
  exit 1
fi
echo "Server läuft:  http://127.0.0.1:40002/admin/"
[ -n "${GREENLINE_NO_BROWSER:-}" ] || open_page http://127.0.0.1:40002/admin/

port=41002
while IFS=$'\t' read -r id uid name; do
  [ -n "$id" ] || continue
  # Ohne gespeicherte Geräte-UID eine neue vergeben. Der Server merkt sie sich.
  [ "$uid" != - ] || uid="$(python3 -c 'import uuid; print(uuid.uuid4())')"
  launch "sprechstelle-$id" target/debug/desktop --user-id "$id" --client-uid "$uid" --disable-command-loop \
    --local-ui-bind "127.0.0.1:$port"
  if wait_for "sprechstelle-$id" "local UI listening"; then
    url="$(grep 'local UI listening' "$RUN/sprechstelle-$id.log" | grep -oE 'http://[0-9.:]+/' | head -1)"
    echo "$id $name:  $url"
    [ -n "${GREENLINE_NO_BROWSER:-}" ] || open_page "$url"
  fi
  port=$((port + 1))
done <<<"$LIST"

echo "Protokolle liegen in $RUN. Beenden mit greenline-stop."
