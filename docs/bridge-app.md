# Bridge-App / Bridge App

[Deutsch](#deutsch) | [English](#english)

## Deutsch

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

### Start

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
[Screenshots der Client-Oberfläche](client-ui-screenshots.md#bridge-app).

Der Routen-Editor nutzt Auswahllisten für lokale Audiogeräte und
Server-Kanäle. Die Geräteliste kommt über `cpal` vom lokalen Audio-Host. Die
Kanalliste wird aus dem Admin-Zustand des Servers geladen, wenn er erreichbar
ist; nutze `--admin`, wenn die Admin-API nicht unter dem abgeleiteten
Standard liegt. Ist die Admin-API nicht erreichbar, greift die App auf die
Standard-Showkanäle zurück, plus alle Kanal-IDs, die schon in den
gespeicherten Bridge-Routen stehen.

### Routenfelder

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

### Beispiel: vMix-PC unter Windows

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

### 4-Draht-Leitungen: Kameras als Matrix-Ports

Für Kameras und andere 4-Draht-Geräte startest Du das Programm `bridge` direkt,
ohne die Bridge-App. Es öffnet ein Mehrkanalgerät (zum Beispiel eine
Dante-Karte) einmal und meldet jeden Gerätekanal als eigene Sprechstelle an:

```sh
cargo run --release -p bridge -- --list-devices
cargo run --release -p bridge -- --server-host 192.0.2.10 \
  --input-device Dante --output-device Dante --lines 1-8=11-18
```

`1-8=11-18` heißt: Gerätekanal 1 bis 8 gehören zu den Sprechstellen 11 bis 18,
jeweils Eingang (von der Kamera) und Ausgang (zur Kamera). Einzelne Leitungen
kommen mit Komma dazu: `1-8=11-18,10=30`.

Alles andere stellst Du im Admin an der Sprechstelle ein:

| Einstellung | Wert für eine Kamera |
| --- | --- |
| Rolle | Bridge |
| Eigener Kanal | der Einzelkanal der Kamera, z. B. „Kam 3 P“ |
| Hören und Sprechen | die Konferenz, z. B. „Kamera Produktion“ |
| Sprechmodus | Offen |

Alle Kameras der Konferenz hören sich gegenseitig, nur nicht sich selbst.

- **Vox:** Eine Leitung sendet erst, wenn ihr Signal über -40 dBFS liegt, und
  schließt eine halbe Sekunde danach. `--vox-db -50` macht sie empfindlicher.
- **Pegel:** `--input-gain` und `--output-gain` gelten für alle Leitungen.
- **Karten mit mehr als 32 Kanälen** erkennt Linux hier nicht von selbst. Gib
  die Kanalzahl an, zum Beispiel `--device-channels 64`.
- **Ausfall:** Einen Server-Neustart überbrückt die Bridge von selbst.
  Verschwindet das Audiogerät, beendet sie sich nach wenigen Sekunden mit einer
  Fehlermeldung, damit ein Dienst sie neu starten kann.

### Sichtbarkeit im Admin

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

### Hinweise zur Paketierung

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

## English

The bridge app is a cross-platform desktop launcher for production audio
machines. It manages multiple bridge routes from one UI and starts one `bridge`
process per route. During development it can run as a local browser UI or as a
Tauri desktop window; both modes use the same config file and route process
manager.

Use it when a Windows vMix PC, macOS laptop, or Linux audio box needs several
in/out routes at once:

- vMix or virtual audio program feed into GreenLine.
- PA output from a GreenLine channel into a USB/audio interface.
- Production monitor or recorder feed from selected channels.
- A carefully isolated duplex bridge where the physical audio interface already
  prevents feedback.

### Start

```sh
cargo run -p bridge-app
```

For the native desktop wrapper:

```sh
cargo run -p bridge-app --features native --bin bridge-app-native
```

Defaults:

- UI bind: `127.0.0.1:41012`
- config file: `intercom-bridge-app.json` compatibility default
- server UDP: `127.0.0.1:40000`
- control WebSocket: `ws://127.0.0.1:40001`
- admin API: derived from the control host as `http://<host>:40002/admin/api/state`

Useful options:

```sh
cargo run -p bridge-app -- --server 192.0.2.10:40000 --control ws://192.0.2.10:40001
cargo run -p bridge-app -- --admin http://192.0.2.10:40002
cargo run -p bridge-app -- --bridge-bin ./bridge --config-file production-bridges.json
cargo run -p bridge-app -- --init-config
cargo run -p bridge-app -- --print-config
cargo run -p bridge-app -- --no-open
```

The app looks for the `bridge` binary next to itself first, then falls back to a
`bridge` executable on `PATH`. Use `--bridge-bin` when running from a packaged
folder or when the bridge binary lives elsewhere.

The Tauri wrapper opens the same bridge manager inside an OS webview window.
Closing the native window asks the manager to stop all launched bridge routes so
production audio child processes are not left running in the background.

A current bridge manager screenshot is included in
[Client UI Screenshots](client-ui-screenshots.md#bridge-app-1).

The route editor uses dropdown controls for local audio devices and server
channels. Device dropdowns are discovered from the local audio host through
`cpal`. Channel dropdowns are loaded from the server admin state when reachable;
use `--admin` when the admin API does not live at the derived default. If the
admin API cannot be reached, the app falls back to the standard show channels
plus any channel IDs already present in the saved bridge routes.

### Route Fields

Each route maps directly to one `bridge` process:

- `id`: stable route identifier inside the bridge app.
- `name`: client name shown in admin.
- `user_id`: numeric GreenLine alias used by the server.
- `mode`: `input`, `output`, or `duplex`.
- `tx_channels`: GreenLine channels fed by the input device, selected from the channel dropdown.
- `listen_channels`: GreenLine channels rendered to the output device, selected from the channel dropdown.
- `input_device` / `output_device`: selected from local audio device dropdowns.
- `codec` and `opus_profile`: normal GreenLine edge codec settings.
- `stereo`: enables stereo receive for output/duplex routes when supported.
- `input_gain` / `output_gain`: local linear gain.
- `note`: operator note shown in bridge status.
- `enabled`: included when using Start Enabled.

The bridge app rejects routes that listen and transmit on the same channel. That
guardrail is intentional because a production bridge can easily create feedback
between PA/program audio and GreenLine audio.

### vMix Windows PC Example

Run the server somewhere reachable on the LAN, then run the bridge app on the
vMix PC:

```sh
cargo run -p bridge-app -- --server 192.0.2.10:40000 --control ws://192.0.2.10:40001
```

Create routes:

| Route | Mode | Device | Channels | Notes |
| --- | --- | --- | --- | --- |
| `program-in` | `input` | vMix/virtual audio output | TX `1` Program | Clean program feed into IFB. |
| `pa-out` | `output` | USB interface/virtual cable | Listen `6` PA | Feed arena PA or vMix input. |
| `production-monitor` | `output` | Headphones/interface | Listen `2` Production PL | Local show-control monitor. |

Use `pcm48` first for wired/local audio quality. Use Opus profiles when network
bandwidth matters more than absolute quality.

### 4-Wire Lines: Cameras as Matrix Ports

For cameras and other 4-wire equipment, run the `bridge` program directly,
without the Bridge App. It opens one multichannel device (a Dante card, for
example) once and registers every device channel as its own station:

```sh
cargo run --release -p bridge -- --list-devices
cargo run --release -p bridge -- --server-host 192.0.2.10 \
  --input-device Dante --output-device Dante --lines 1-8=11-18
```

`1-8=11-18` means: device channels 1 to 8 belong to stations 11 to 18, each with
its input (from the camera) and output (to the camera). Add single lines with a
comma: `1-8=11-18,10=30`.

Everything else is set at the station in the admin UI:

| Setting | Value for a camera |
| --- | --- |
| Role | Bridge |
| Own channel | the camera's single channel, e.g. "Kam 3 P" |
| Listen and talk | the conference, e.g. "Kamera Produktion" |
| Talk mode | Open |

All cameras on the conference hear each other, but never themselves.

- **VOX:** a line sends only while its signal is above -40 dBFS and closes half
  a second later. `--vox-db -50` makes it more sensitive.
- **Levels:** `--input-gain` and `--output-gain` apply to all lines.
- **Cards with more than 32 channels** are not detected on Linux. Give the
  channel count, for example `--device-channels 64`.
- **Failures:** the bridge survives a server restart. If the audio device
  disappears, it exits with an error after a few seconds so that a service can
  restart it.

### Admin Visibility

Bridge routes still appear as normal clients with role `bridge`. The admin UI
shows:

- selected bridge mode
- selected input/output device names
- listen/TX channels
- local input/output gains
- route note
- input/output meters and queue health
- warnings for feedback-risk or PA/program bridge mistakes

The server also includes the live bridge status in `GET /admin/api/state` under
each session’s `bridge` field.

### Packaging Notes

For a production machine, ship the native `bridge-app-native` binary and
`bridge` in the same folder so the launcher can find the bridge binary without
extra configuration. Build the native development binary with:

```sh
cargo build -p bridge-app --features native --bin bridge-app-native --release
```

The Tauri bundle config lives at `clients/bridge-app/tauri.conf.json`. Platform
installers should be produced on the target OS or a CI runner prepared for Tauri
packaging. The helper script follows the same host defaults as the native client
app:

```sh
clients/bridge-app/scripts/package-native.sh
```

The non-native browser mode remains useful for headless hosts and quick
SSH/remote setup.
