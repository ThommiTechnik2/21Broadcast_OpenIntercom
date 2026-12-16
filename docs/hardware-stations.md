# Stationstypen / Station Types

[Deutsch](#deutsch) | [English](#english)

## Deutsch

Dieses Dokument legt fest, welche Hardware an welcher Produktionsposition zum
Einsatz kommt. Es ergänzt [hardware.md](hardware.md#deutsch), das die
Inbetriebnahme der Boards und die Prototyp-Stückliste behandelt.

Stand: Planung. Nichts davon ist schon gebaut, außer es ist anders vermerkt.

### Übersicht

| Position | Stationstyp | Audio | Netzwerk | Stand |
| --- | --- | --- | --- | --- |
| Arbeitsplätze (Regie, Produktion, Grafik, Replay, …) | Stream Deck+ mit Raspberry Pi 4 | USB-Headset | Ethernet / PoE | erste Version ([Deck-Bridge](../clients/deck/README.md#deutsch)) |
| Kommentatoren | Merging Anubis, 4-Draht | AES67 (Dante im AES67-Modus) | Ethernet | getestet |
| Drahtlose Kamera, Aufnahmeleitung | ESP32-Beltpack | Analoges Headset über ES8388 | WLAN | Firmware in Inbetriebnahme |
| Gäste, Backup | Mobile App (iOS/Android) | Telefon-Headset | WLAN / Mobilfunk | vorhanden, siehe [mobile-clients.md](mobile-clients.md#deutsch) |

### 1. Arbeitsplatz: Stream Deck+ mit Raspberry Pi 4

Ein Tastenpanel ohne zusätzlichen Rechner am Platz. Der Pi sitzt in einem
gemeinsamen Gehäuse hinter dem Stream Deck.

```
┌──────────── Gehäuse ────────────┐
│ Stream Deck+                    │
│      │ USB                      │
│   Raspberry Pi 4 (Pi-Client) ───┼── Ethernet / PoE ── GreenLine-Server
│      │ USB                      │
└──────┼──────────────────────────┘
    USB-Headset
```

#### Hardware

| Teil | Hinweise |
| --- | --- |
| Raspberry Pi 4, 2 GB | Reicht für Pi-Client und Deck-Bridge. Auf Mac/CI für `aarch64` bauen, nicht auf dem Pi. |
| PoE-HAT (optional) | Ein Kabel pro Platz. Sonst das offizielle USB-C-Netzteil mit 5 V / 3 A. |
| Elgato Stream Deck+ | 8 LCD-Tasten, 4 Drehregler mit Druckfunktion, Touch-Leiste. |
| USB-Headset | Kabelgebundenes USB-Headset mit Mikrofonarm (z. B. Klasse Jabra Evolve). Bluetooth-Dongles wegen der Latenz meiden. |
| microSD, A1/A2, Endurance-Klasse | Ein schreibgeschütztes Root-Dateisystem einplanen, damit hartes Ausschalten nichts beschädigt. |
| Gehäuse | 3D-gedrucktes Rückgehäuse, das Pi und Zugentlastung der Kabel aufnimmt. |

#### Software

- Vorhanden: `clients/pi` wählt das USB-Headset über Suchmuster mit
  `--input-device` / `--output-device`. Die lokale API auf Port `41001` bietet
  `channels/:id` (Kanal-Taste: `down`/`up`/`toggle`), `talk`, `buttons/:id`,
  `calls/:id`, `reply`, `alerts` und `state`.
- **Deck-Bridge** `clients/deck` (erste Version):
  - Taste drücken/loslassen → `POST /channels/<id>/down` / `up` bzw. `toggle`
    (Talk auf einen Kanal, wie die Tasten der App)
  - `GET /state` alle 250 ms → Beschriftung und Farbe der Tasten (spricht,
    rastend, Ruf). Reihenfolge aus `channel_order`, eigener Kanal aus
    `own_channel`, Rufer samt ihrem eigenen Kanal aus `channel_rosters`.
  - Bibliothek: Rust-Crate `elgato-streamdeck` 0.14 (Stream Deck+ mit
    Tasten, Drehreglern und Touch-Leiste unterstützt)
- systemd-Units für Pi-Client und Deck-Bridge, udev-Regel und
  `install.sh` liegen in `clients/deck/pi/`. Gebaut wird per GitHub Actions
  (Workflow *Pi build*, Ubuntu 22.04 ARM), nicht auf dem Pi.

Bedienung und Installation: [Deck-Bridge](../clients/deck/README.md#deutsch).

#### Drehregler

Die vier Drehregler stellen die Hörlautstärke der oberen Tastenreihe ein,
Drücken wechselt für 10 Sekunden zur unteren Reihe. Antippen der Touch-Leiste
schaltet das Mithören an/aus. Die Bridge schreibt das über `PUT /config` zurück (gesammelt
alle 150 ms). Ein eigener Endpunkt `/listen/:channel/level` wäre später
schlanker.

### 2. Kommentatorplatz: Merging Anubis

Die Anubis bringt Kommentatoren-Headsets, Sprechtasten und Abhöre bereits mit.
Die Einbindung ist getestet.

- Das Audionetz läuft mit AES67. Alle Dante-Geräte sind im AES67-Modus, sodass
  sich die Anubis (von Haus aus RAVENNA/AES67) und die Dante-Geräte ein Netz
  teilen.
- Die Programmtöne werden per AES67 für die Abhöre der Kommentatoren an die
  Anubis geroutet.
- Das Talkback ist als 4-Draht in der Anubis-Software von Merging eingerichtet.
  Es kommt als 4-Draht beim GreenLine-Server an: Talkback vom Kommentator in
  GreenLine, Intercom-Rückweg von GreenLine zurück zur Anubis.
- Sprechtasten und Abhörmischung bleiben in der Anubis. GreenLine sieht den
  Kommentatorplatz als 4-Draht-Endpunkt.
- Getesteter Hardware-Weg: eine Dante-PCIe-Karte Marian Clara E im Rechner, auf
  dem die GreenLine-Bridge läuft. Die Karte meldet sich als normales Audiogerät,
  ein Treiber für eine virtuelle Soundkarte ist nicht nötig.

### 3. Beltpack: ESP32

Für drahtlose Kamera und Aufnahmeleitung. Die Firmware liegt in
`clients/esp32`.

- Board: jetzt Ai-Thinker ESP32 Audio Kit V2.2 (ES8388); ESP32-S3-Korvo-2 als
  späteres Ziel mit mehr Reserve.
- Bedienung: PTT, bis zu vier dedizierte Tasten (A–D), Antwort-/Ruf-Taste,
  optionales ST7789-Display.
- Headset: analog, über den Kopfhörer-/Mikrofonweg des ES8388. Der Anschluss
  ist noch offen (siehe [hardware.md](hardware.md#deutsch)).
- Die Akkulaufzeit mit aktivem WLAN muss vor der ersten Veranstaltung gemessen
  werden.

### Infrastruktur

Davon hängt jeder Stationstyp ab:

- **Netzwerk:** eigenes Intercom-VLAN, PoE-Switch für die Arbeitsplätze,
  QoS-Markierung für UDP-Audio.
- **WLAN für Beltpacks:** eigene 5-GHz-Access-Points, kein geteiltes
  Gästenetz, Roaming-Abdeckung in der ganzen Halle getestet.
- **Server:** fester Host und feste IP, USV, dokumentierter Ablauf für einen
  Neustart.
- **AES67-Netz:** alle Dante-Geräte im AES67-Modus, eine PTP-Clock-Quelle,
  Programmtöne und Kommentatoren-4-Drähte im selben Netz.
- **Betrieb:** Ladestation und Ersatzakkus für Beltpacks, ein
  Ersatz-Arbeitsplatz, beschriftete Kabel und Positionen.

### Offene Entscheidungen

- Deck-Bibliothek: Unterstützung für Stream Deck+ bestätigen (Tasten,
  Drehregler, Touch-Leiste).
- Headset-Anschluss und Ziel-Akkulaufzeit der Beltpacks.
- Lautstärke-Endpunkt in der lokalen API für die Bedienung per Drehregler.

## English

This document defines which hardware each production position uses. It
complements [hardware.md](hardware.md#english), which covers board bring-up and the
prototype BOM.

Status: planning. Nothing here is built yet unless marked otherwise.

### Overview

| Position | Station type | Audio | Network | Status |
| --- | --- | --- | --- | --- |
| Desk positions (director, producer, graphics, replay, ...) | Stream Deck+ with Raspberry Pi 4 | USB headset | Ethernet / PoE | first version ([deck bridge](../clients/deck/README.md#english)) |
| Commentators | Merging Anubis, 4-wire | AES67 (Dante in AES67 mode) | Ethernet | tested |
| Wireless camera, floor manager | ESP32 beltpack | Analog headset via ES8388 | Wi-Fi | firmware in bring-up |
| Guests, backup | Mobile app (iOS/Android) | Phone headset | Wi-Fi / cellular | exists, see [mobile-clients.md](mobile-clients.md#english) |

### 1. Desk Station: Stream Deck+ With Raspberry Pi 4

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

#### Hardware

| Item | Notes |
| --- | --- |
| Raspberry Pi 4, 2 GB | Enough for the pi client and deck bridge. Build on Mac/CI for `aarch64`, not on the Pi. |
| PoE HAT (optional) | One cable per position. Otherwise official 5 V / 3 A USB-C supply. |
| Elgato Stream Deck+ | 8 LCD keys, 4 rotary encoders with push, touch strip. |
| USB headset | Wired USB headset with boom mic (e.g. Jabra Evolve class). Avoid Bluetooth dongles because of latency. |
| microSD, A1/A2, endurance class | Plan a read-only root filesystem for hard power-off. |
| Enclosure | 3D-printed back housing that holds Pi and cable strain relief. |

#### Software

- Existing: `clients/pi` with `--input-device` / `--output-device` pattern
  matching selects the USB headset. The local API on port `41001` exposes
  `channels/:id` (channel key: `down`/`up`/`toggle`), `talk`, `buttons/:id`,
  `calls/:id`, `reply`, `alerts` and `state`.
- **Deck bridge** `clients/deck` (first version):
  - key down/up → `POST /channels/<id>/down` / `up` or `toggle` (talk on one
    channel, like the app's keys)
  - polls `GET /state` every 250 ms → key labels and colors (talking,
    latched, call). Order from `channel_order`, own channel from
    `own_channel`, callers with their own channel from `channel_rosters`.
  - library: Rust crate `elgato-streamdeck` 0.14 (Stream Deck+ keys,
    encoders and touch strip supported)
- systemd units for the pi client and deck bridge, the udev rule and
  `install.sh` live in `clients/deck/pi/`. Builds run on GitHub Actions
  (*Pi build* workflow, Ubuntu 22.04 ARM), not on the Pi.

Operation and installation: [deck bridge](../clients/deck/README.md#english).

#### Encoders

The four encoders set the listen level of the upper key row; pressing switches to
the lower row for 10 seconds. Tapping the touch strip toggles listen.
The bridge writes this back through `PUT /config` (batched every 150 ms). A
dedicated `/listen/:channel/level` endpoint would be leaner later.

### 2. Commentator Station: Merging Anubis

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

### 3. Beltpack: ESP32

For the wireless camera and floor manager. Firmware lives in `clients/esp32`.

- Board: Ai-Thinker ESP32 Audio Kit V2.2 (ES8388) now; ESP32-S3-Korvo-2 as a
  later target with more headroom.
- Controls: PTT, up to four dedicated buttons (A-D), reply/alert button,
  optional ST7789 display.
- Headset: analog, via the ES8388 headphone/mic path. Connector still open
  (see [hardware.md](hardware.md#english)).
- Battery runtime with Wi-Fi active must be measured before the first event.

### Infrastructure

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

### Open Decisions

- Deck library: confirm Stream Deck+ support (keys, encoders, touch strip).
- Beltpack headset connector and target battery runtime.
- Volume endpoint in the local API for encoder control.
