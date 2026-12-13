# Stationstypen

**Deutsch** | [English](hardware-stations.md)

Dieses Dokument legt fest, welche Hardware an welcher Produktionsposition zum
Einsatz kommt. Es ergänzt [hardware.de.md](hardware.de.md), das die
Inbetriebnahme der Boards und die Prototyp-Stückliste behandelt.

Stand: Planung. Nichts davon ist schon gebaut, außer es ist anders vermerkt.

## Übersicht

| Position | Stationstyp | Audio | Netzwerk | Stand |
| --- | --- | --- | --- | --- |
| Arbeitsplätze (Regie, Produktion, Grafik, Replay, …) | Stream Deck+ mit Raspberry Pi 4 | USB-Headset | Ethernet / PoE | geplant |
| Kommentatoren | Merging Anubis, 4-Draht | AES67 (Dante im AES67-Modus) | Ethernet | getestet |
| Drahtlose Kamera, Aufnahmeleitung | ESP32-Beltpack | Analoges Headset über ES8388 | WLAN | Firmware in Inbetriebnahme |
| Gäste, Backup | Mobile App (iOS/Android) | Telefon-Headset | WLAN / Mobilfunk | vorhanden, siehe [mobile-clients.de.md](mobile-clients.de.md) |

## 1. Arbeitsplatz: Stream Deck+ mit Raspberry Pi 4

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

### Hardware

| Teil | Hinweise |
| --- | --- |
| Raspberry Pi 4, 2 GB | Reicht für Pi-Client und Deck-Bridge. Auf Mac/CI für `aarch64` bauen, nicht auf dem Pi. |
| PoE-HAT (optional) | Ein Kabel pro Platz. Sonst das offizielle USB-C-Netzteil mit 5 V / 3 A. |
| Elgato Stream Deck+ | 8 LCD-Tasten, 4 Drehregler mit Druckfunktion, Touch-Leiste. |
| USB-Headset | Kabelgebundenes USB-Headset mit Mikrofonarm (z. B. Klasse Jabra Evolve). Bluetooth-Dongles wegen der Latenz meiden. |
| microSD, A1/A2, Endurance-Klasse | Ein schreibgeschütztes Root-Dateisystem einplanen, damit hartes Ausschalten nichts beschädigt. |
| Gehäuse | 3D-gedrucktes Rückgehäuse, das Pi und Zugentlastung der Kabel aufnimmt. |

### Software

- Vorhanden: `clients/pi` wählt das USB-Headset über Suchmuster mit
  `--input-device` / `--output-device`. Die lokale API auf Port `41001` bietet
  `talk`, `buttons/:id`, `calls/:id`, `reply`, `alerts` und `state`.
- Neu: ein Dienst **Deck-Bridge** nach dem Vorbild von `clients/pi-gpio`:
  - Taste drücken/loslassen → `POST /buttons/<id>/down` / `up` (oder `talk`,
    `reply`, `calls`)
  - `GET /state` abfragen → Beschriftung und Farbe der Tasten (spricht, hört,
    eingehender Ruf, Alert)
  - JSON-Zuordnung von Deck-Taste zu Aktion, wie `pi-buttons.json`
  - Kandidat für die Bibliothek: Rust-Crate `elgato-streamdeck`
    (Unterstützung für Stream Deck+ prüfen, bevor wir uns festlegen)
- systemd-Units für Pi-Client und Deck-Bridge, automatischer Start beim
  Booten.

### Drehregler

Die vier Drehregler des Stream Deck+ eignen sich für die Hörpegel pro Kanal.
Die lokale API hat heute keinen eigenen Endpunkt für Lautstärke; Pegel lassen
sich nur über `PUT /config` ändern. Ein kleiner Endpunkt nach dem Muster
`/listen/:channel/level` würde das sauber lösen.

## 2. Kommentatorplatz: Merging Anubis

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

## 3. Beltpack: ESP32

Für drahtlose Kamera und Aufnahmeleitung. Die Firmware liegt in
`clients/esp32`.

- Board: jetzt Ai-Thinker ESP32 Audio Kit V2.2 (ES8388); ESP32-S3-Korvo-2 als
  späteres Ziel mit mehr Reserve.
- Bedienung: PTT, bis zu vier dedizierte Tasten (A–D), Antwort-/Ruf-Taste,
  optionales ST7789-Display.
- Headset: analog, über den Kopfhörer-/Mikrofonweg des ES8388. Der Anschluss
  ist noch offen (siehe [hardware.de.md](hardware.de.md)).
- Die Akkulaufzeit mit aktivem WLAN muss vor der ersten Veranstaltung gemessen
  werden.

## Infrastruktur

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

## Offene Entscheidungen

- Deck-Bibliothek: Unterstützung für Stream Deck+ bestätigen (Tasten,
  Drehregler, Touch-Leiste).
- Headset-Anschluss und Ziel-Akkulaufzeit der Beltpacks.
- Lautstärke-Endpunkt in der lokalen API für die Bedienung per Drehregler.
