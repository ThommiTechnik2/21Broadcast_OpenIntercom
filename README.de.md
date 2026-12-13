# OpenIntercom (GreenLine)

**Deutsch** | [English](README.md)

OpenIntercom ist ein IP-Intercom-System für Live-Produktionen: Regie,
Produktion, Moderatoren-/Reporter-IFB, Schiedsrichter, Kamerateam, PA und Programmton in einem
Netzwerk. Der Produktname in der Software ist **GreenLine**.

Der Server verwaltet das gesamte Routing und Mischen. Die Clients (Desktop,
Mobil, Raspberry Pi, ESP32-Beltpack, Audio-Bridges) senden und empfangen Audio
per UDP und werden zentral über eine Admin-Weboberfläche konfiguriert.

Stand: frühe Entwicklung, gedacht für vertrauenswürdige lokale Netzwerke.
Siehe [SECURITY.de.md](SECURITY.de.md).

## Komponenten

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

## Schnellstart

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

## Dokumentation

Einrichtung und Betrieb:

- [Native App](docs/native-app.de.md)
- [Mobile Clients](docs/mobile-clients.de.md)
- [Bridge-App](docs/bridge-app.de.md)
- [ESP32-Beltpack-Firmware](clients/esp32/README.de.md)
- [Screenshots der Client-Oberfläche](docs/client-ui-screenshots.de.md)
- [Ablaufplan für Feldtests](docs/field-testing.de.md)

Hardware:

- [Stationstypen pro Produktionsposition](docs/hardware-stations.de.md)
- [Hardware-Plan und Prototyp-Stückliste](docs/hardware.de.md)

Design und Erkenntnisse:

- [IFB-Workflows für Moderatoren und Reporter](docs/ifb-talent-workflows.de.md)
- [Erweitertes Routing und Oberfläche](docs/advanced-routing-ui.de.md)
- [Erkenntnisse zu Codecs](docs/codec-findings.de.md)
- [Benchmarks für die Transkription](docs/transcription-benchmarks.de.md)
- [Modell-Assets](docs/model-assets.de.md)

Pflege des Repositorys:

- [Release-Automatisierung](docs/release-automation.de.md)
- [Richtlinie für erzeugte Artefakte](docs/generated-artifacts.de.md)
- [Hygiene des öffentlichen Repositorys](docs/public-repo-hygiene.de.md)
- [Hinweise zu Drittanbieter-Komponenten](THIRD_PARTY_NOTICES.de.md)

## Lizenz

MIT, siehe [LICENSE](LICENSE). Mitgelieferte Modell-Assets haben eigene
Lizenzen, siehe [THIRD_PARTY_NOTICES.de.md](THIRD_PARTY_NOTICES.de.md).
