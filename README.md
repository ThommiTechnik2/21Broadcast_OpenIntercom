# OpenIntercom (GreenLine)

<p><img src="clients/app/branding/greenline-wordmark.svg" alt="GreenLine by 21Broadcast" width="320"></p>

[Deutsch](#deutsch) | [English](#english)

## Deutsch

OpenIntercom ist ein IP-Intercom-System für Live-Produktionen: Regie,
Produktion, Moderatoren-/Reporter-IFB, Schiedsrichter, Kamerateam, PA und Programmton in einem
Netzwerk. Der Produktname in der Software ist **GreenLine**.

Der Server verwaltet das gesamte Routing und Mischen. Die Clients (Desktop,
Mobil, Raspberry Pi, ESP32-Beltpack, Audio-Bridges) senden und empfangen Audio
per UDP und werden zentral über eine Admin-Weboberfläche konfiguriert.

Stand: fortgeschrittene Entwicklung gedacht für vertrauenswürdige lokale Netzwerke.
Siehe [SECURITY.md](SECURITY.md#deutsch).

### Komponenten

| Pfad | Was es ist |
| --- | --- |
| `server` | Intercom-Server: Mischer (48 kHz), Routing, IFB, Admin-Oberfläche und -API, optionale Bereinigungs-DSP und Transkription. |
| `server-app` | Tauri-Desktop-Hülle für den Server (macOS). |
| `common` | Gemeinsames Protokoll und gemeinsame Typen. |
| `clients/core` | Gemeinsame Rust-Client-Runtime. |
| `clients/desktop` | Desktop-Client mit lokaler HTTP-Oberfläche und -API. |
| `clients/app` | Native Desktop-App (Tauri) und App für iOS/Android. |
| `clients/pi` | Raspberry-Pi-Client mit lokaler API. |
| `clients/pi-gpio` | GPIO-Tasten für den Pi-Client. |
| `clients/deck` | Stream-Deck+-Bridge für den Pi-Client (Tasten, Drehregler, Touch-Leiste). |
| `clients/bridge`, `clients/bridge-app` | Audio-Bridges für Programmton, PA, Recorder, vMix; Starter für mehrere Routen. |
| `clients/esp32` | ESP-IDF-Firmware für das Ai-Thinker ESP32 Audio Kit (Beltpack). |
| `tools` | Admin-CLI, Proxy für Netzwerkstörungen, Modell-Downloads, Benchmarks, Repo-Prüfungen. |

### Schnellstart

Voraussetzung ist eine aktuelle Rust-Toolchain.

```sh
# Server (UDP-Audio 40000, Steuer-WebSocket 40001, Admin 40002)
cargo run -p server

# zwei Desktop-Clients auf demselben Rechner
cargo run -p desktop -- --user-id 1
cargo run -p desktop -- --user-id 2
```

Die Admin-Oberfläche öffnest Du unter `http://127.0.0.1:40002/admin/`.

**Alles auf einmal starten und beenden:**

| | macOS (Doppelklick) | Linux / Terminal |
| --- | --- | --- |
| Starten | `greenline-start.command` | `./greenline-start.sh` |
| Beenden | `greenline-stop.command` | `./greenline-stop.sh` |

Das Startskript liest die Sprechstellen aus `intercom-state.json` und startet
den Server und alle, die auf diesem Rechner laufen. Handys, Raspberry Pi und
Beltpacks starten selbst und werden übersprungen, ebenso Sprechstellen, die
noch kein Gerät haben. `./greenline-start.sh 1 2` startet nur die Sprechstellen 1 und 2, `./greenline-start.sh server` nur den
Server. Die Protokolle liegen in `target/greenline`.

**Server als Dienst auf AlmaLinux 10:** Das Skript baut den Server, öffnet die
Firewall-Ports und richtet den Start beim Einschalten ein. Die Datei am Ende
ist freigestellt und übernimmt eine vorhandene Konfiguration. Nach einem
`git pull` aktualisiert derselbe Aufruf ohne Datei den Server.

```bash
./server/linux/install-alma.sh intercom-state.json
```

Für native App, Mobil-Builds, Pi und ESP32 den Anleitungen unten folgen.

### Bedienung auf einen Blick

- Jeder Kanal hat **eine Taste** und daneben einen Lautstärkeregler.
- **Taste halten** = sprechen, **doppeltippen** = rastend,
  rastende Taste antippen = schließen.
- **Regler ziehen** = lauter/leiser, **Regler antippen** = mithören an/aus.
- **Gelb** = jemand ruft Dich oder spricht auf dieser Konferenz oder Leitung,
  **blinkend** = er spricht gerade. Rufe an andere siehst Du nicht.
- Ruft Dich jemand, leuchtet **die Taste des Rufers** gelb: halten = antworten.
- **ON AIR** (nur für Kommentatoren eingerichtet): einmal drücken = Mikrofon
  aufs Tonpult, noch einmal = aus. Eine Sprechtaste unterbricht es, solange sie
  offen ist. Nach einem Verbindungsverlust ist es immer aus.
- Im Admin zeigt die **Live-Sprechmatrix**, wer wohin spricht und wer zuhört.

<p><img src="docs/assets/stream-deck-on-air.jpg" alt="Stream Deck+ als Sprechstelle eines Kommentators, ON AIR ist an" width="480"></p>

Ausführlich: [Bedienung](docs/operation.md#deutsch).

### Neu in dieser Version

- Sprechen und Hören in einer Taste pro Kanal (halten / doppeltippen), mit
  Lautstärkeregler daneben.
- Eigener Kanal pro Sprechstelle, immer gehört. Ein Ruf darauf lässt die
  Taste des Rufers leuchten; halten = antworten (Rückfall:
  Auto-Reverse per Direktruf).
- Tasten-Reihenfolge pro Client im Admin festlegbar.
- Ruf-Anzeige auf allen Sprechstellen, auch ohne Stimme (Taste gedrückt
  genügt).
- Live-Sprechmatrix für EIC/Kommando im Admin.
- Stream-Deck+-Bridge für den Raspberry Pi, fertige Pi-Pakete per GitHub
  Actions. Regler in dB für die Taste darüber, nach Druck für die untere Reihe.
- ON-AIR-Taste für Kommentatoren in App, Browser und auf dem Stream Deck. Der
  Weg bis zum Tonpult ist noch nicht mit echter Audio-Hardware erprobt.
- IFB im Admin für alle Sprechstellen, auch für 4-Draht-Leitungen: Das Programm
  wird leiser, solange jemand ruft. Absenkung in dB.
- Grüne LEDs zeigen, welche Sprechstellen Dich rufen können.
- Exklusive Buttons.
- Admin: neue Clients lassen sich sofort speichern; gelöschte Offline-Clients
  verschwinden aus der Liste.

### Dokumentation

Einrichtung und Betrieb:

- [Bedienung](docs/operation.md#deutsch)
- [Stream-Deck+-Bridge (Pi)](clients/deck/README.md#deutsch)
- [Native App](docs/native-app.md#deutsch)
- [Mobile Clients](docs/mobile-clients.md#deutsch)
- [Bridge-App](docs/bridge-app.md#deutsch)
- [ESP32-Beltpack-Firmware](clients/esp32/README.md#deutsch)
- [Screenshots der Client-Oberfläche](docs/client-ui-screenshots.md#deutsch)
- [Ablaufplan für Feldtests](docs/field-testing.md#deutsch)

Hardware:

- [Stationstypen pro Produktionsposition](docs/hardware-stations.md#deutsch)
- [Hardware-Plan und Prototyp-Stückliste](docs/hardware.md#deutsch)
- [Beltpack-Bau (ESP32): Stückliste, LEMO-Belegung, offene Punkte](docs/beltpack-build.md#deutsch)

Design und Erkenntnisse:

- [IFB-Workflows für Moderatoren und Reporter](docs/ifb-talent-workflows.md#deutsch)
- [Erweitertes Routing und Oberfläche](docs/advanced-routing-ui.md#deutsch)
- [Erkenntnisse zu Codecs](docs/codec-findings.md#deutsch)
- [Benchmarks für die Transkription](docs/transcription-benchmarks.md#deutsch)
- [Modell-Assets](docs/model-assets.md#deutsch)

Pflege des Repositorys:

- [Release-Automatisierung](docs/release-automation.md#deutsch)
- [Richtlinie für erzeugte Artefakte](docs/generated-artifacts.md#deutsch)
- [Hygiene des öffentlichen Repositorys](docs/public-repo-hygiene.md#deutsch)
- [Hinweise zu Drittanbieter-Komponenten](THIRD_PARTY_NOTICES.md#deutsch)

### Lizenz

MIT, siehe [LICENSE](LICENSE). Mitgelieferte Modell-Assets haben eigene
Lizenzen, siehe [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md#deutsch).

## English

OpenIntercom is an IP intercom system for live production: director,
producer, presenter/reporter IFB, referees, camera crew, PA and program audio on one
network. The product name inside the software is **GreenLine**.

The server owns all routing and mixing. Clients (desktop, mobile, Raspberry
Pi, ESP32 beltpack, audio bridges) send and receive audio over UDP and are
configured centrally through a web admin UI.

Status: early development, intended for trusted local networks. See
[SECURITY.md](SECURITY.md#english).

### Components

| Path | What it is |
| --- | --- |
| `server` | Intercom server: mixer (48 kHz), routing, IFB, admin UI and API, optional cleanup DSP and transcription. |
| `server-app` | Tauri desktop wrapper for the server (macOS). |
| `common` | Shared protocol and types. |
| `clients/core` | Shared Rust client runtime. |
| `clients/desktop` | Desktop client with local HTTP UI and API. |
| `clients/app` | Native desktop app (Tauri) and iOS/Android app. |
| `clients/pi` | Raspberry Pi client with local API. |
| `clients/pi-gpio` | GPIO buttons for the Pi client. |
| `clients/deck` | Stream Deck+ bridge for the Pi client (keys, encoders, touch strip). |
| `clients/bridge`, `clients/bridge-app` | Audio bridges for program feed, PA, recorders, vMix; multi-route launcher. |
| `clients/esp32` | ESP-IDF firmware for the Ai-Thinker ESP32 Audio Kit (beltpack). |
| `tools` | Admin CLI, network impairment proxy, model downloads, benchmarks, repo checks. |

### Quick Start

Requires a current Rust toolchain.

```sh
# server (UDP audio 40000, control WebSocket 40001, admin 40002)
cargo run -p server

# two desktop clients on the same machine
cargo run -p desktop -- --user-id 1
cargo run -p desktop -- --user-id 2
```

Open the admin UI at `http://127.0.0.1:40002/admin/`.

**Start and stop everything at once:** double-click `greenline-start.command`
and `greenline-stop.command` on macOS, or run `./greenline-start.sh` and
`./greenline-stop.sh` on Linux. The start script reads the stations from
`intercom-state.json` and starts the server plus every station that runs on
this computer; phones, Pis and beltpacks start themselves and are skipped,
as are stations without a device yet.
`./greenline-start.sh 1 2` starts only stations 1 and 2,
`./greenline-start.sh server` only the server. Logs are in `target/greenline`.

**Server as a service on AlmaLinux 10:** the script builds the server, opens the
firewall ports and starts it at boot. The file argument is optional and imports
an existing configuration. After a `git pull`, run it again without the file to
update the server.

```bash
./server/linux/install-alma.sh intercom-state.json
```

For the native app, mobile builds, the Pi and the ESP32, follow the guides
below.

### Operation at a glance

- Every channel has **one key** with a volume knob next to it.
- **Hold the key** to talk, **double-tap** to latch, tap a latched key to close
  it.
- **Drag the knob** for louder/quieter, **tap the knob** to switch listening
  on/off.
- **Yellow** = someone calls you or uses this conference or line, **blinking** =
  they are speaking. Calls to others are not shown.
- When someone calls you, **their key** lights yellow: hold it to reply.
- **ON AIR** (only set up for commentators): press once = microphone to the
  sound desk, press again = off. A talk key interrupts it while it is open.
  After a lost connection it is always off.
- In the admin, the **live talk matrix** shows who talks where and who
  listens.

<p><img src="docs/assets/stream-deck-on-air.jpg" alt="Stream Deck+ as a commentator's station, ON AIR is on" width="480"></p>

Details: [Operation](docs/operation.md#english).

### New in this version

- One key per channel for talking and listening (hold / double-tap), with a
  volume knob next to it.
- Own channel per station, always listened. A call on it lights the caller's
  key; hold it to reply (fallback: auto-reverse via direct call).
- Key order per client, set in the admin.
- Call indication on every station, even without voice (a pressed key is
  enough).
- Live talk matrix for the EIC/command position in the admin.
- Stream Deck+ bridge for the Raspberry Pi, ready-made Pi packages via GitHub
  Actions. Dials in dB for the key above, after a push for the lower row.
- ON AIR key for commentators in the app, the browser and on the Stream Deck.
  The path to the sound desk has not been tried with real audio hardware yet.
- IFB in the admin for every station, 4-wire lines included: the program gets
  quieter while someone calls. Dimming in dB.
- Green LEDs show which stations can call you.
- Exclusive buttons.
- Admin: new clients save right away; deleted offline clients leave the
  list.

### Documentation

Setup and operation:

- [Operation](docs/operation.md#english)
- [Stream Deck+ bridge (Pi)](clients/deck/README.md#english)
- [Native app](docs/native-app.md#english)
- [Mobile clients](docs/mobile-clients.md#english)
- [Bridge app](docs/bridge-app.md#english)
- [ESP32 beltpack firmware](clients/esp32/README.md#english)
- [Client UI screenshots](docs/client-ui-screenshots.md#english)
- [Field testing runbook](docs/field-testing.md#english)

Hardware:

- [Station types per production position](docs/hardware-stations.md#english)
- [Hardware plan and prototype BOM](docs/hardware.md#english)
- [Beltpack build (ESP32): parts, LEMO pinout, open points](docs/beltpack-build.md#english)

Design and findings:

- [IFB workflows for presenters and reporters](docs/ifb-talent-workflows.md#english)
- [Advanced routing and UI](docs/advanced-routing-ui.md#english)
- [Codec findings](docs/codec-findings.md#english)
- [Transcription benchmarks](docs/transcription-benchmarks.md#english)
- [Model assets](docs/model-assets.md#english)

Repository maintenance:

- [Release automation](docs/release-automation.md#english)
- [Generated artifact policy](docs/generated-artifacts.md#english)
- [Public repository hygiene](docs/public-repo-hygiene.md#english)
- [Third-party notices](THIRD_PARTY_NOTICES.md#english)

### License

MIT, see [LICENSE](LICENSE). Bundled model assets carry their own licenses, see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md#english).
