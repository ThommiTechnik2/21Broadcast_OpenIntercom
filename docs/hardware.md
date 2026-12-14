# GreenLine: Hardware-Plan / GreenLine Hardware Plan

[Deutsch](#deutsch) | [English](#english)

## Deutsch

Dies ist ein funktionierender Hardware-Weg für die ersten günstigen Geräte.
Preise und Verfügbarkeit ändern sich oft; vor der Bestellung prüfen.

Welcher Stationstyp an welche Produktionsposition kommt, steht in
[hardware-stations.md](hardware-stations.md#deutsch).
Bauplan fürs ESP32-Beltpack: [beltpack-build.md](beltpack-build.md#deutsch).

### Empfohlener erster Weg

Während der Inbetriebnahme Pi und ESP32 parallel nutzen:

- Raspberry Pi Zero 2 W oder Pi 4/5 als erster Feld- bzw. Referenz-Client.
- Ai-Thinker ESP32 Audio Kit V2.2 / ESP32-A1S mit ES8388 als erstes
  eingetroffenes Embedded-Audio-Ziel.
- ESP32-S3-Korvo-2 bleibt ein stärkeres späteres Ziel, falls wir mehr
  CPU-Reserve für Opus oder Sprachverarbeitung auf dem Gerät brauchen.

Begründung:

- Den Pi-Client gibt es bereits. Er bietet eine stabile Linux-Basis für Audio,
  GPIO, Opus und Feldtests.
- Das Ai-Thinker ESP32 Audio Kit V2.2 hat ein ESP32-A1S-Modul, auf gängigen
  V2.2-Boards den ES8388-Codec, Audioanschlüsse auf der Platine,
  Lautsprecherverstärker-Steuerung, Tasten und genug I/O, um die
  Embedded-Architektur schnell zu prüfen.
- Das ESP32-S3-Korvo-2 hat ein aktuelles ESP-IDF/ADF-Board-Support-Package,
  ESP32-S3, 16 MB Flash, 8 MB PSRAM, zwei Mikrofone, einen Mono-Codec,
  Lautsprecherausgang, Akkuanschluss und genug Peripherie für ein späteres
  Gerät mit mehr Reserve.
- Das ESP32-LyraT V4.3 hat einen Stereo-Codec, Kopfhörerausgang,
  Lautsprecherausgänge, zwei Mikrofone, Akkuladung und ein
  ESP32-WROVER-E-Modul. Ältere LyraT-Varianten sind aber womöglich
  abgekündigt (EOL). Wenn LyraT, dann V4.3.

Quellen:

- Espressif ESP32-S3-Korvo-2, Benutzerhandbuch:
  https://docs.espressif.com/projects/esp-adf/en/latest/design-guide/dev-boards/user-guide-esp32-s3-korvo-2.html
- Espressif ESP32-S3-Korvo-2, Produktseite:
  https://www.espressif.com/en/dev-board/esp32-s3-korvo-2-en
- Espressif ESP32-S3-Korvo-2, BSP:
  https://components.espressif.com/components/espressif/esp32_s3_korvo_2
- Espressif ESP32-LyraT V4.3, Anleitung:
  https://espressif-docs.readthedocs-hosted.com/projects/esp-adf/en/latest/design-guide/dev-boards/get-started-esp32-lyrat.html
- Raspberry Pi Zero 2 W:
  https://www.raspberrypi.com/products/raspberry-pi-zero-2-w/
- Ai-Thinker ESP32-A1S AudioKit SDK:
  https://github.com/Ai-Thinker-Open/ESP32-A1S-AudioKit

### Prototyp-Stückliste

#### Pi-Referenzgerät

| Teil | Anz. | Hinweise |
| --- | ---: | --- |
| Raspberry Pi Zero 2 W | 1 | Linux-Referenz-Client; laut offizieller Produktseite 65 mm × 30 mm, Preisklasse um 15 $, mit WLAN. |
| USB-Audio-Stick oder Pi-kompatibles I2S-Audio-HAT | 1 | Nach Headset-Anschluss wählen; USB ist für die Inbetriebnahme am schnellsten. |
| Taster für PTT | 1 | Schließer, zwischen GPIO und Masse. |
| Taster für dedizierte Wege | 2–4 | Regie, PA, Reservekanal. |
| Pull-up-Beschaltung | nach Bedarf | Wenn möglich interne Pull-ups nutzen; active-low ist die Standardkonfiguration. |
| 5-V-USB-Powerbank | 1 | Eine Powerbank wählen, die unter WLAN-Last stabilen Strom liefert. |
| Gehäuse | 1 | PTT, dedizierte Tasten, Headset, Ladeanschluss und Status-LEDs müssen zugänglich sein. |

#### ESP32-Embedded-Gerät

| Teil | Anz. | Hinweise |
| --- | ---: | --- |
| Ai-Thinker ESP32 Audio Kit V2.2 / ESP32-A1S | 1 | Aktuelles Embedded-Ziel für die Inbetriebnahme, auf gängigen V2.2-Boards mit ES8388-Codec. |
| ESP32-S3-Korvo-2 | 1 | Späteres Ziel mit mehr Reserve: ESP32-S3, PSRAM, zwei Mikrofone, Codec, Lautsprecherausgang. |
| Lautsprecher 4 Ω / 3 W oder Headset-Verkabelung | 1 | Die Korvo-2-Doku empfiehlt einen 4-Ω-/3-W-Lautsprecher für den Lautsprecherausgang. |
| Li-Ion-Akku mit Schutzschaltung | 1 | Die Korvo-2-Doku empfiehlt ausdrücklich geschützte Li-Ion-Zellen. |
| Taster für PTT | 1 | An GPIO, mit Entprellung in der Firmware. |
| Taster für dedizierte Wege | 2–4 | Sprechwege zu Regie/PA/Kanälen. |
| Robustes Gehäuse | 1 | Mikrofonöffnung kurz und frei halten. |

Optionaler Weg mit Breakout-Boards, falls kein Audio-Entwicklungsboard
verwendet wird:

| Teil | Anz. | Hinweise |
| --- | ---: | --- |
| I2S-MEMS-Mikrofon-Breakout | 1 | Das Adafruit-SPH0645-Breakout ist eine praktische Referenz für ein Digitalmikrofon. |
| I2S-Lautsprecherverstärker / Kopfhörer-Codec | 1 | Für praxistaugliches Abhören nötig; für GreenLine einen Codec mit Kopfhörertreiber bevorzugen. |
| ESP32-S3-Modul/Entwicklungsboard mit PSRAM | 1 | Für Opus kein Board ohne PSRAM wählen. |

### Tastenlayout

Minimales Feldgerät:

- Große PTT an der Seite oder vorne: regulärer Sprechweg zu
  Schiedsrichter/Schiri-Team.
- Kleine Taste `Director`: dedizierter Weg zum Regie-/IFB-Interrupt-Kanal.
- Kleine Taste `PA`: dedizierter Weg zum PA-Bridge-Kanal.
- Optionale Taste `Spare`: pro Veranstaltung in der Admin-Oberfläche
  konfiguriert.

Standardverhalten:

- PTT ist tastend.
- Director ist tastend.
- PA sollte mechanisch gegen versehentliches Drücken geschützt sein oder nur
  dann rastend konfiguriert werden, wenn der Bediener das ausdrücklich will.
- Sind mehrere Tasten aktiv, wird an die Vereinigung aller konfigurierten
  Sendeaktionen gesendet, einschließlich Kanalrouten und Direktrouten zu
  Benutzern.

### Anforderungen an Audio und Mechanik

Mikrofon:

- MEMS-Mikrofone bevorzugen, deren Rauschabstand (SNR) mindestens den
  Empfehlungen in Espressifs Hinweisen zum Mikrofondesign entspricht.
- Die Schallöffnung größer als 1 mm und den Schallweg kurz halten.
- Das Mikrofon nicht hinter Schaumstoff, dickem Kunststoff oder einem langen
  Kanal vergraben.

Lautsprecher/Headset:

- Für Schiedsrichter Headset bzw. Ohrhörer statt offenem Lautsprecher
  bevorzugen.
- Für Tests auf dem Labortisch ist der Lautsprecherausgang in Ordnung.
- Bevor ein Gehäuse festgelegt wird, prüfen, ob der Kopfhörerpegel in einer
  lauten Eishalle bzw. Arena ausreicht.

Stromversorgung:

- In der ESP32-Firmware den WLAN-Energiesparmodus abschalten.
- Akkulaufzeit mit aktivem WLAN und durchgehendem Audioempfang prüfen.
- Ladeanschluss und Netzschalter außen am Gehäuse anbringen.

Robustheit:

- Tasten müssen mit Handschuhen erreichbar sein.
- PTT muss wiederholtes kräftiges Drücken aushalten.
- Bei frühen Feldtests ist Zugentlastung der Kabel wichtiger als ein kompaktes
  Gehäuse.

### Offene Entscheidungen

Aktuelle Hardware für GOU-59:

- Board: Ai-Thinker ESP32 Audio Kit V2.2 / ESP32-A1S.
- Codec-Weg: zuerst ES8388; AC101-Varianten sind ein eigenes
  Folgethema für den Codec-Treiber.
- Erster Firmware-Weg: ESP-IDF-Projekt unter `clients/esp32` mit PCM16, PCM24
  und PCM48. Der Hardware-Weg ES8388/I2S bleibt fest auf `48 kHz`, `16 Bit`,
  Stereo; PCM16 und PCM24 werden am Paketrand per Software umgerechnet. Opus
  folgt erst nach CPU- und Latenzmessungen.
- Aktueller Software-Stand: `pcm48` klingt auf dem Ai-Thinker ESP32 Audio Kit
  V2.2 ausgezeichnet und gilt als empfohlener Qualitätsmodus. `pcm16` ist als
  Fallback mit geringer Bandbreite brauchbar; das verbleibende Knistern durch
  Resampling wird in GOU-85 verfolgt.
- Weg zur Aufnahmequalität: standardmäßig der differenzielle
  Board-Mikrofoneingang des ES8388, `9 dB` Mikrofon-PGA, linker
  Aufnahmekanal, Hochpass/DC-Blocker aktiv und Software-Mikrofonverstärkung
  `100 %`. Mit den Capture-Health-Pegeln im Admin prüfen, dass weder roh noch
  in Software übersteuert wird, bevor ESP32-Codecs mit höherer Rate probiert
  werden.
- Vom Server verwaltete Audiokonfiguration: Die obigen Werte sind die
  geflashten Rückfallwerte. Ist für einen Client `esp32_audio.enabled=true`
  konfiguriert, überschreibt der Server zur Laufzeit per `config_update`
  ADC-Eingang, PGA-Verstärkung, Aufnahmekanal, Hochpass,
  Software-Verstärkungen sowie Modus und Pegel des Sidetones.
- Lokales Mithören: Optionaler ESP32-Sidetone wird unter
  `Intercom ESP32 Client -> Local sidetone / self-monitor` konfiguriert.
  Firmware-Sidetone ist der sichere Modus für die Inbetriebnahme, mit einem
  lokalen Audio-Frame Verzögerung. Die Felder für Line-Bypass-Sidetone im
  ES8388 bleiben zur Übersicht in der Config-JSON. Sidetone über den
  Codec-Bypass ist derzeit fest abgeschaltet, bis der feste
  Wiedergabe-/Aufnahme-Grundstand stabil ist.

Diese Punkte sind Vorgaben für Verpackung und Produkt in GOU-64 und für das
erste physische Gerät:

- Headset-Anschluss: 3,5 mm TRRS, 3,5 mm TRS plus separates Mikrofon,
  USB-C-Audio oder nur Lautsprecher/Mikrofon.
- Akkuziel: erwartete Laufzeit pro Veranstaltung.
- Gehäuse-Priorität: Handgerät, Beltpack oder fest montierte Box.
- Benötigte Anzahl dedizierter Tasten am ersten physischen Gerät.

### Freigabe-Hürde für die Inbetriebnahme

Ernsthafte Opus-Optimierung auf dem ESP32 erst beginnen, wenn:

- Audio-Ein- und Ausgang mit `pcm48` zuverlässig funktionieren und die
  Qualität des `pcm16`-Fallbacks entweder akzeptiert oder über GOU-85
  verbessert ist.
- WLAN-Empfang und -Senden mit abgeschaltetem Energiesparmodus stabil sind.
- PSRAM-Puffer die Mikrofon- und Jitter-Warteschlangen aufnehmen.
- Die CPU-Reserve gemessen ist: erst für PCM, dann für Opus-Dekodierung, dann
  für Opus-Kodierung.
- Physische PTT und eine dedizierte Taste zuverlässig funktionieren.

## English

This is a working hardware path for the first low-cost units. Prices and stock
change often; verify before ordering.

Which station type goes to which production position is described in
[hardware-stations.md](hardware-stations.md#english).
Build plan for the ESP32 beltpack: [beltpack-build.md](beltpack-build.md#english).

### Recommended First Path

Use both Pi and ESP32 during bring-up:

- Raspberry Pi Zero 2 W or Pi 4/5 as the first field/reference client.
- Ai-Thinker ESP32 Audio Kit V2.2 / ESP32-A1S with ES8388 as the first
  received embedded audio target.
- ESP32-S3-Korvo-2 remains a stronger later target if we need more CPU headroom
  for embedded Opus or voice processing.

Reasoning:

- The Pi client already exists and gives us a stable Linux baseline for audio,
  GPIO, Opus, and field testing.
- Ai-Thinker ESP32 Audio Kit V2.2 has an ESP32-A1S module, ES8388 codec on
  common V2.2 boards, onboard audio connectors, speaker amp control, buttons,
  and enough I/O to validate the embedded architecture quickly.
- ESP32-S3-Korvo-2 has a current ESP-IDF/ADF board support package, ESP32-S3,
  16 MB flash, 8 MB PSRAM, two microphones, mono codec, speaker output, battery
  socket, and enough onboard peripherals for a later higher-headroom unit.
- ESP32-LyraT V4.3 has a stereo codec, headphone output, speaker outputs, dual
  microphones, battery charging, and an ESP32-WROVER-E module, but older LyraT
  variants may be EOL. Prefer V4.3 if using LyraT.

Sources:

- Espressif ESP32-S3-Korvo-2 user guide:
  https://docs.espressif.com/projects/esp-adf/en/latest/design-guide/dev-boards/user-guide-esp32-s3-korvo-2.html
- Espressif ESP32-S3-Korvo-2 board page:
  https://www.espressif.com/en/dev-board/esp32-s3-korvo-2-en
- Espressif ESP32-S3-Korvo-2 BSP:
  https://components.espressif.com/components/espressif/esp32_s3_korvo_2
- Espressif ESP32-LyraT V4.3 guide:
  https://espressif-docs.readthedocs-hosted.com/projects/esp-adf/en/latest/design-guide/dev-boards/get-started-esp32-lyrat.html
- Raspberry Pi Zero 2 W:
  https://www.raspberrypi.com/products/raspberry-pi-zero-2-w/
- Ai-Thinker ESP32-A1S AudioKit SDK:
  https://github.com/Ai-Thinker-Open/ESP32-A1S-AudioKit

### Prototype BOM

#### Pi Reference Unit

| Item | Qty | Notes |
| --- | ---: | --- |
| Raspberry Pi Zero 2 W | 1 | Linux reference client; official product page lists it as a 65 mm x 30 mm, $15-class board with Wi-Fi. |
| USB audio dongle or Pi-compatible I2S audio HAT | 1 | Choose based on headset connector; USB is fastest for bring-up. |
| Momentary PTT button | 1 | Normally-open, wired to GPIO and ground. |
| Momentary dedicated buttons | 2-4 | Director, PA, spare channel buttons. |
| Pull-up wiring | as needed | Use internal pull-ups when possible; active-low config is default. |
| 5 V USB battery pack | 1 | Use a pack that can supply stable current under Wi-Fi load. |
| Enclosure | 1 | Must expose PTT, dedicated buttons, headset, charging, and status LEDs. |

#### ESP32 Embedded Unit

| Item | Qty | Notes |
| --- | ---: | --- |
| Ai-Thinker ESP32 Audio Kit V2.2 / ESP32-A1S | 1 | Current embedded bring-up target with ES8388 codec on common V2.2 boards. |
| ESP32-S3-Korvo-2 | 1 | Later higher-headroom target: ESP32-S3, PSRAM, two microphones, codec, speaker output. |
| 4 ohm / 3 W speaker or headset wiring | 1 | Korvo-2 docs recommend a 4-ohm, 3-watt speaker for speaker output. |
| Li-ion battery with protection circuit | 1 | Korvo-2 docs explicitly recommend protected Li-ion cells. |
| Momentary PTT button | 1 | Use GPIO with debounce in firmware. |
| Momentary dedicated buttons | 2-4 | Director/PA/channel talk routes. |
| Rugged enclosure | 1 | Keep microphone opening short and clear. |

Optional breakout route if not using an audio dev board:

| Item | Qty | Notes |
| --- | ---: | --- |
| I2S MEMS microphone breakout | 1 | Adafruit SPH0645 breakout is a convenient digital mic reference. |
| I2S speaker amp / headphone codec | 1 | Needed for practical monitoring; prefer a codec with headphone driver for GreenLine. |
| ESP32-S3 module/dev board with PSRAM | 1 | Do not choose a no-PSRAM board for Opus work. |

### Button Layout

Minimum field unit:

- Large side/front PTT: regular referee/ref-team talk route.
- Small `Director` button: dedicated route to director/IFB interrupt channel.
- Small `PA` button: dedicated route to PA bridge channel.
- Optional `Spare` button: configured per event from the admin UI.

Default behavior:

- PTT is momentary.
- Director is momentary.
- PA should be guarded physically or configured as latching only if the operator
  explicitly wants it.
- Multiple active buttons transmit to the union of their configured transmit
  actions, including channel routes and direct-user routes.

### Audio And Mechanical Requirements

Microphone:

- Prefer MEMS microphones with SNR at or above the guidance in Espressif's
  microphone design notes.
- Keep the acoustic opening above 1 mm and the pickup path short.
- Do not bury the microphone behind foam, thick plastic, or a long tunnel.

Speaker/headset:

- For referee use, prefer headset/earpiece monitoring over an open speaker.
- For bench testing, speaker output is acceptable.
- Before committing to an enclosure, test that the headphone output level is
  sufficient in a noisy rink/venue.

Power:

- Disable Wi-Fi power save on ESP32 firmware.
- Validate battery runtime with Wi-Fi active and continuous receive audio.
- Put charging and power switch access on the enclosure exterior.

Durability:

- Buttons must be reachable with gloves.
- PTT must survive repeated hard presses.
- Cable strain relief matters more than a compact enclosure for early field
  testing.

### Open Decisions

Current GOU-59 hardware:

- Board: Ai-Thinker ESP32 Audio Kit V2.2 / ESP32-A1S.
- Codec path: ES8388 first; AC101 variants should be treated as a separate
  codec-driver follow-up.
- Initial firmware path: ESP-IDF project under `clients/esp32` with PCM16,
  PCM24, and PCM48. The ES8388/I2S hardware path stays fixed at `48 kHz`,
  `16-bit`, stereo; PCM16 and PCM24 are software-converted at the packet edge.
  Opus remains later after CPU and latency measurements.
- Current software baseline: `pcm48` sounds excellent on the Ai-Thinker ESP32
  Audio Kit V2.2 and should be treated as the recommended quality mode. `pcm16`
  is usable as a low-bandwidth fallback, with remaining resampling crackle
  tracked in GOU-85.
- Capture quality path: default to the ES8388 differential board-mic input,
  `9 dB` mic PGA gain, left capture channel, high-pass/DC blocker enabled, and
  software mic gain at `100%`. Use admin capture-health meters to confirm no
  raw or software clipping before trying higher-rate ESP32 codecs.
- Server-owned audio config: the above values are the flashed fallback. When
  `esp32_audio.enabled=true` is configured for a client, the server overrides
  ADC input, PGA gain, capture channel, high-pass, software gains, and sidetone
  mode/gain at runtime through `config_update`.
- Local monitoring: optional ESP32 sidetone is configured in
  `Intercom ESP32 Client -> Local sidetone / self-monitor`. Firmware sidetone
  is the safe bring-up mode with one local audio-frame of delay. ES8388
  line-bypass sidetone fields are retained in config JSON for visibility, but
  codec-bypass sidetone is currently forced off until the fixed playback/capture
  baseline is stable.

These are packaging/product inputs for GOU-64 and the first physical unit:

- Headset connector: 3.5 mm TRRS, 3.5 mm TRS plus separate mic, USB-C audio,
  or speaker/mic only.
- Battery target: expected runtime per event.
- Enclosure priority: handheld, belt pack, or mounted box.
- Required number of dedicated buttons on the first physical unit.

### Bring-Up Gate

Do not start serious ESP32 Opus optimization until:

- Audio input/output works reliably with `pcm48`, and `pcm16` fallback quality
  is either accepted or improved through GOU-85.
- Wi-Fi receive/transmit is stable with power save disabled.
- PSRAM buffers hold mic and jitter queues.
- CPU headroom is measured for PCM, then Opus decode, then Opus encode.
- Physical PTT and one dedicated button work reliably.
