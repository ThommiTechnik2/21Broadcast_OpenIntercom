# OpenIntercom (GreenLine)

[Deutsch](README.de.md) | **English**

OpenIntercom is an IP intercom system for live production: director,
producer, presenter/reporter IFB, referees, camera crew, PA and program audio on one
network. The product name inside the software is **GreenLine**.

The server owns all routing and mixing. Clients (desktop, mobile, Raspberry
Pi, ESP32 beltpack, audio bridges) send and receive audio over UDP and are
configured centrally through a web admin UI.

Status: early development, intended for trusted local networks. See
[SECURITY.md](SECURITY.md).

## Components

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

## Quick Start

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

## Documentation

Setup and operation:

- [Native app](docs/native-app.md)
- [Mobile clients](docs/mobile-clients.md)
- [Bridge app](docs/bridge-app.md)
- [ESP32 beltpack firmware](clients/esp32/README.md)
- [Client UI screenshots](docs/client-ui-screenshots.md)
- [Field testing runbook](docs/field-testing.md)

Hardware:

- [Station types per production position](docs/hardware-stations.md)
- [Hardware plan and prototype BOM](docs/hardware.md)

Design and findings:

- [IFB workflows for presenters and reporters](docs/ifb-talent-workflows.md)
- [Advanced routing and UI](docs/advanced-routing-ui.md)
- [Codec findings](docs/codec-findings.md)
- [Transcription benchmarks](docs/transcription-benchmarks.md)
- [Model assets](docs/model-assets.md)

Repository maintenance:

- [Release automation](docs/release-automation.md)
- [Generated artifact policy](docs/generated-artifacts.md)
- [Public repository hygiene](docs/public-repo-hygiene.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## License

MIT, see [LICENSE](LICENSE). Bundled model assets carry their own licenses, see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
