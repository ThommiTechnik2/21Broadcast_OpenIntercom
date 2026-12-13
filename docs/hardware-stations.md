# Station Types

[Deutsch](hardware-stations.de.md) | **English**

This document defines which hardware each production position uses. It
complements [hardware.md](hardware.md), which covers board bring-up and the
prototype BOM.

Status: planning. Nothing here is built yet unless marked otherwise.

## Overview

| Position | Station type | Audio | Network | Status |
| --- | --- | --- | --- | --- |
| Desk positions (director, producer, graphics, replay, ...) | Stream Deck+ with Raspberry Pi 4 | USB headset | Ethernet / PoE | planned |
| Commentators | Merging Anubis, 4-wire | AES67 (Dante in AES67 mode) | Ethernet | tested |
| Wireless camera, floor manager | ESP32 beltpack | Analog headset via ES8388 | Wi-Fi | firmware in bring-up |
| Guests, backup | Mobile app (iOS/Android) | Phone headset | Wi-Fi / cellular | exists, see [mobile-clients.md](mobile-clients.md) |

## 1. Desk Station: Stream Deck+ With Raspberry Pi 4

A key panel without an extra computer at the position. The Pi sits behind
the Stream Deck in a shared enclosure.

```
┌──────────── enclosure ──────────┐
│ Stream Deck+                    │
│      │ USB                      │
│   Raspberry Pi 4 (pi client) ───┼── Ethernet / PoE ── GreenLine server
│      │ USB                      │
└──────┼──────────────────────────┘
    USB headset
```

### Hardware

| Item | Notes |
| --- | --- |
| Raspberry Pi 4, 2 GB | Enough for the pi client and deck bridge. Build on Mac/CI for `aarch64`, not on the Pi. |
| PoE HAT (optional) | One cable per position. Otherwise official 5 V / 3 A USB-C supply. |
| Elgato Stream Deck+ | 8 LCD keys, 4 rotary encoders with push, touch strip. |
| USB headset | Wired USB headset with boom mic (e.g. Jabra Evolve class). Avoid Bluetooth dongles because of latency. |
| microSD, A1/A2, endurance class | Plan a read-only root filesystem for hard power-off. |
| Enclosure | 3D-printed back housing that holds Pi and cable strain relief. |

### Software

- Existing: `clients/pi` with `--input-device` / `--output-device` pattern
  matching selects the USB headset. The local API on port `41001` exposes
  `talk`, `buttons/:id`, `calls/:id`, `reply`, `alerts` and `state`.
- New: a **deck bridge** service, modeled on `clients/pi-gpio`:
  - key down/up → `POST /buttons/<id>/down` / `up` (or `talk`, `reply`, `calls`)
  - poll `GET /state` → key labels and colors (talking, listening, incoming
    call, alert)
  - JSON mapping from deck key to action, like `pi-buttons.json`
  - candidate library: Rust crate `elgato-streamdeck` (verify Stream Deck+
    support before committing)
- systemd units for pi client and deck bridge, auto-start on boot.

### Encoders

The four Stream Deck+ encoders suit per-channel listen levels. The local API
has no dedicated volume endpoint today; levels can only change through
`PUT /config`. A small `/listen/:channel/level` style endpoint would make this
clean.

## 2. Commentator Station: Merging Anubis

The Anubis already provides commentator headsets, talk keys and monitoring.
Integration has been tested.

- The audio network runs AES67. All Dante devices are in AES67 mode, so the
  Anubis (natively RAVENNA/AES67) and Dante devices share one network.
- Program feeds are routed to the Anubis over AES67 for commentator
  monitoring.
- Talkback is set up as a 4-wire in Merging's Anubis software. It reaches the
  GreenLine server as a 4-wire: talkback from the commentator into GreenLine,
  intercom return from GreenLine back to the Anubis.
- Talk keys and monitoring mix stay in the Anubis. GreenLine sees the
  commentator position as a 4-wire endpoint.
- Tested hardware path: a Marian Clara E Dante PCIe card in the machine
  running the GreenLine bridge. The card appears as a regular audio device, so
  no virtual sound card driver is needed.

## 3. Beltpack: ESP32

For the wireless camera and floor manager. Firmware lives in `clients/esp32`.

- Board: Ai-Thinker ESP32 Audio Kit V2.2 (ES8388) now; ESP32-S3-Korvo-2 as a
  later target with more headroom.
- Controls: PTT, up to four dedicated buttons (A-D), reply/alert button,
  optional ST7789 display.
- Headset: analog, via the ES8388 headphone/mic path. Connector still open
  (see [hardware.md](hardware.md)).
- Battery runtime with Wi-Fi active must be measured before the first event.

## Infrastructure

Things every station type depends on:

- **Network:** dedicated intercom VLAN, PoE switch for desk stations, QoS
  marking for UDP audio.
- **Wi-Fi for beltpacks:** dedicated 5 GHz access points, no shared guest
  network, roaming coverage tested across the whole venue.
- **Server:** fixed host and IP, UPS, documented restart procedure.
- **AES67 network:** all Dante devices in AES67 mode, one PTP clock source,
  program feeds and commentator 4-wires on the same network.
- **Operations:** charging station and spare batteries for beltpacks, spare
  desk station, labeled cables and positions.

## Open Decisions

- Deck library: confirm Stream Deck+ support (keys, encoders, touch strip).
- Beltpack headset connector and target battery runtime.
- Volume endpoint in the local API for encoder control.
