#!/usr/bin/env bash
# Lädt MediaMTX (WHIP/WHEP/SRT-Medienserver) nach tools/pgm-preview/bin/
# und prüft die SHA-256-Prüfsumme. Kein Homebrew nötig.
set -euo pipefail

VERSION="${MEDIAMTX_VERSION:-v1.22.1}"
DIR="$(cd "$(dirname "$0")" && pwd)"
BIN="$DIR/bin"

case "$(uname -s)-$(uname -m)" in
  Darwin-arm64)  PLATFORM=darwin_arm64 ;;
  Darwin-x86_64) PLATFORM=darwin_amd64 ;;
  Linux-x86_64)  PLATFORM=linux_amd64 ;;
  Linux-aarch64) PLATFORM=linux_arm64 ;;
  *) echo "Plattform nicht unterstützt: $(uname -s)-$(uname -m)" >&2; exit 1 ;;
esac

FILE="mediamtx_${VERSION}_${PLATFORM}.tar.gz"
BASE="https://github.com/bluenviron/mediamtx/releases/download/${VERSION}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "Lade $FILE ..."
curl -fsSL -o "$TMP/$FILE" "$BASE/$FILE"
curl -fsSL -o "$TMP/checksums.sha256" "$BASE/checksums.sha256"

EXPECTED="$(grep -E " \*?${FILE}\$" "$TMP/checksums.sha256" | awk '{print $1}')"
if command -v sha256sum >/dev/null; then
  ACTUAL="$(sha256sum "$TMP/$FILE" | awk '{print $1}')"
else
  ACTUAL="$(shasum -a 256 "$TMP/$FILE" | awk '{print $1}')"
fi
if [ -z "$EXPECTED" ] || [ "$EXPECTED" != "$ACTUAL" ]; then
  echo "Prüfsumme stimmt nicht!" >&2; exit 1
fi

mkdir -p "$BIN"
tar -xzf "$TMP/$FILE" -C "$BIN" mediamtx
echo "OK: $BIN/mediamtx ($VERSION)"
