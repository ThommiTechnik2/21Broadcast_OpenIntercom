#!/usr/bin/env bash
# Beendet alles, was greenline-start gestartet hat.
set -euo pipefail
cd "$(dirname "$0")"

RUN=target/greenline
stopped=0
# Erst die Sprechstellen, zuletzt der Server.
for file in "$RUN"/sprechstelle-*.pid "$RUN"/server.pid; do
  [ -f "$file" ] || continue
  pid="$(cat "$file")"
  # Nur beenden, wenn hinter der Nummer wirklich noch GreenLine steckt.
  case "$(ps -p "$pid" -o args= 2>/dev/null || true)" in
    target/debug/server* | target/debug/desktop*)
      kill "$pid" 2>/dev/null || true
      for _ in $(seq 1 25); do
        kill -0 "$pid" 2>/dev/null || break
        sleep 0.2
      done
      if kill -0 "$pid" 2>/dev/null; then kill -9 "$pid" 2>/dev/null || true; fi
      echo "Beendet: $(basename "$file" .pid)"
      stopped=$((stopped + 1))
      ;;
  esac
  rm -f "$file"
done
[ "$stopped" -gt 0 ] || echo "GreenLine war nicht über greenline-start gestartet."
