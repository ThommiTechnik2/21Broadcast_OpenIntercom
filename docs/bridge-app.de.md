# Bridge-App

**Deutsch** | [English](bridge-app.md)

Die Bridge-App ist ein plattformübergreifender Desktop-Starter für
Produktions-Audiorechner. Sie verwaltet mehrere Bridge-Routen in einer
Oberfläche und startet pro Route einen eigenen `bridge`-Prozess. Während der
Entwicklung läuft sie als lokale Browser-Oberfläche oder als
Tauri-Desktopfenster. Beide Varianten nutzen dieselbe Konfigurationsdatei und
denselben Prozessmanager für die Routen.

Sie ist gedacht für einen vMix-PC unter Windows, einen macOS-Laptop oder eine
Linux-Audiobox, die mehrere Ein- und Ausgangsrouten gleichzeitig braucht:

- vMix- oder virtuelles Audio als Programmton in GreenLine.
- PA-Ausgang von einem GreenLine-Kanal auf ein USB-/Audio-Interface.
- Produktions-Abhöre oder Recorder-Zuspielung aus ausgewählten Kanälen.
- Eine sorgfältig getrennte Duplex-Bridge, bei der das physische
  Audio-Interface Rückkopplungen bereits verhindert.

## Start

```sh
cargo run -p bridge-app
```

Für die native Desktop-Hülle:

```sh
cargo run -p bridge-app --features native --bin bridge-app-native
```

Standardwerte:

- UI-Bind: `127.0.0.1:41012`
- Konfigurationsdatei: `intercom-bridge-app.json` (Standard aus Kompatibilitätsgründen)
- Server-UDP: `127.0.0.1:40000`
- Steuer-WebSocket: `ws://127.0.0.1:40001`
- Admin-API: abgeleitet vom Steuer-Host als `http://<host>:40002/admin/api/state`

Nützliche Optionen:

```sh
cargo run -p bridge-app -- --server 192.0.2.10:40000 --control ws://192.0.2.10:40001
cargo run -p bridge-app -- --admin http://192.0.2.10:40002
cargo run -p bridge-app -- --bridge-bin ./bridge --config-file production-bridges.json
cargo run -p bridge-app -- --init-config
cargo run -p bridge-app -- --print-config
cargo run -p bridge-app -- --no-open
```

Die App sucht das `bridge`-Programm zuerst im eigenen Ordner und danach im
`PATH`. Nutze `--bridge-bin`, wenn Du aus einem paketierten Ordner startest
oder das Bridge-Programm woanders liegt.

Die Tauri-Hülle öffnet denselben Bridge-Manager in einem Webview-Fenster des
Betriebssystems. Wird das native Fenster geschlossen, stoppt der Manager alle
gestarteten Bridge-Routen. So laufen keine Audio-Kindprozesse der Produktion
unbemerkt im Hintergrund weiter.

Einen aktuellen Screenshot des Bridge-Managers findest Du unter
[Screenshots der Client-Oberfläche](client-ui-screenshots.de.md#bridge-app).

Der Routen-Editor nutzt Auswahllisten für lokale Audiogeräte und
Server-Kanäle. Die Geräteliste kommt über `cpal` vom lokalen Audio-Host. Die
Kanalliste wird aus dem Admin-Zustand des Servers geladen, wenn er erreichbar
ist; nutze `--admin`, wenn die Admin-API nicht unter dem abgeleiteten
Standard liegt. Ist die Admin-API nicht erreichbar, greift die App auf die
Standard-Showkanäle zurück, plus alle Kanal-IDs, die schon in den
gespeicherten Bridge-Routen stehen.

## Routenfelder

Jede Route entspricht genau einem `bridge`-Prozess:

- `id`: feste Kennung der Route innerhalb der Bridge-App.
- `name`: Client-Name, der im Admin angezeigt wird.
- `user_id`: numerischer GreenLine-Alias, den der Server verwendet.
- `mode`: `input`, `output` oder `duplex`.
- `tx_channels`: GreenLine-Kanäle, die vom Eingangsgerät gespeist werden, ausgewählt aus der Kanalliste.
- `listen_channels`: GreenLine-Kanäle, die auf das Ausgangsgerät gegeben werden, ausgewählt aus der Kanalliste.
- `input_device` / `output_device`: ausgewählt aus den lokalen Audiogeräten.
- `codec` und `opus_profile`: die üblichen Codec-Einstellungen am GreenLine-Rand.
- `stereo`: aktiviert Stereo-Empfang für Output-/Duplex-Routen, wo unterstützt.
- `input_gain` / `output_gain`: lokale lineare Verstärkung.
- `note`: Bedienernotiz, die im Bridge-Status angezeigt wird.
- `enabled`: wird bei „Start Enabled“ mitgestartet.

Die Bridge-App lehnt Routen ab, die auf demselben Kanal hören und senden. Diese
Schutzregel ist Absicht: Eine Produktions-Bridge erzeugt sehr leicht eine
Rückkopplung zwischen PA-/Programmton und GreenLine-Audio.

## Beispiel: vMix-PC unter Windows

Starte den Server an einer im LAN erreichbaren Stelle und dann die Bridge-App
auf dem vMix-PC:

```sh
cargo run -p bridge-app -- --server 192.0.2.10:40000 --control ws://192.0.2.10:40001
```

Routen anlegen:

| Route | Modus | Gerät | Kanäle | Hinweise |
| --- | --- | --- | --- | --- |
| `program-in` | `input` | vMix-/virtueller Audioausgang | TX `1` Program | Sauberer Programmton ins IFB. |
| `pa-out` | `output` | USB-Interface/virtuelles Kabel | Listen `6` PA | Speist die Hallen-PA oder einen vMix-Eingang. |
| `production-monitor` | `output` | Kopfhörer/Interface | Listen `2` Production PL | Lokale Abhöre für die Showsteuerung. |

Für kabelgebundene/lokale Audioqualität zuerst `pcm48` verwenden. Opus-Profile
nutzen, wenn Netzwerkbandbreite wichtiger ist als bestmögliche Qualität.

## Sichtbarkeit im Admin

Bridge-Routen erscheinen weiterhin als normale Clients mit der Rolle `bridge`.
Die Admin-Oberfläche zeigt:

- gewählten Bridge-Modus
- gewählte Ein-/Ausgangsgeräte
- Hör-/TX-Kanäle
- lokale Ein-/Ausgangsverstärkung
- Routennotiz
- Ein-/Ausgangspegel und Zustand der Warteschlangen
- Warnungen bei Rückkopplungsgefahr oder Fehlern bei PA-/Programm-Bridges

Der Server liefert den Live-Status der Bridge außerdem in
`GET /admin/api/state` im Feld `bridge` jeder Session.

## Hinweise zur Paketierung

Für einen Produktionsrechner liefere das native Programm `bridge-app-native`
und `bridge` im selben Ordner aus. Dann findet der Starter das
Bridge-Programm ohne weitere Konfiguration. Das native Entwicklungs-Binary
baust Du mit:

```sh
cargo build -p bridge-app --features native --bin bridge-app-native --release
```

Die Tauri-Bundle-Konfiguration liegt in `clients/bridge-app/tauri.conf.json`.
Installer für die einzelnen Plattformen sollten auf dem Zielbetriebssystem oder
auf einem für Tauri-Paketierung vorbereiteten CI-Runner gebaut werden. Das
Hilfsskript verwendet dieselben Host-Standards wie die native Client-App:

```sh
clients/bridge-app/scripts/package-native.sh
```

Der nicht-native Browser-Modus bleibt nützlich für Rechner ohne Bildschirm und
für schnelle Einrichtung per SSH bzw. aus der Ferne.
