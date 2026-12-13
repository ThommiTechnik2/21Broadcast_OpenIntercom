# OpenIntercom (GreenLine)

[Deutsch](#deutsch) | [English](#english)

## Deutsch

OpenIntercom ist ein IP-Intercom-System für Live-Produktionen: Regie,
Produktion, Moderatoren-/Reporter-IFB, Schiedsrichter, Kamerateam, PA und Programmton in einem
Netzwerk. Der Produktname in der Software ist **GreenLine**.

Der Server verwaltet das gesamte Routing und Mischen. Die Clients (Desktop,
Mobil, Raspberry Pi, ESP32-Beltpack, Audio-Bridges) senden und empfangen Audio
per UDP und werden zentral über eine Admin-Weboberfläche konfiguriert.

Stand: frühe Entwicklung, gedacht für vertrauenswürdige lokale Netzwerke.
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

Für native App, Mobil-Builds, Pi und ESP32 den Anleitungen unten folgen.

### Dokumentation

Einrichtung und Betrieb:

- [Native App](docs/native-app.md#deutsch)
- [Mobile Clients](docs/mobile-clients.md#deutsch)
- [Bridge-App](docs/bridge-app.md#deutsch)
- [ESP32-Beltpack-Firmware](clients/esp32/README.md#deutsch)
- [Screenshots der Client-Oberfläche](docs/client-ui-screenshots.md#deutsch)
- [Ablaufplan für Feldtests](docs/field-testing.md#deutsch)

Hardware:

- [Stationstypen pro Produktionsposition](docs/hardware-stations.md#deutsch)
- [Hardware-Plan und Prototyp-Stückliste](docs/hardware.md#deutsch)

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

For the native app, mobile builds, the Pi and the ESP32, follow the guides
below.

### Documentation

Setup and operation:

- [Native app](docs/native-app.md#english)
- [Mobile clients](docs/mobile-clients.md#english)
- [Bridge app](docs/bridge-app.md#english)
- [ESP32 beltpack firmware](clients/esp32/README.md#english)
- [Client UI screenshots](docs/client-ui-screenshots.md#english)
- [Field testing runbook](docs/field-testing.md#english)

Hardware:

- [Station types per production position](docs/hardware-stations.md#english)
- [Hardware plan and prototype BOM](docs/hardware.md#english)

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
