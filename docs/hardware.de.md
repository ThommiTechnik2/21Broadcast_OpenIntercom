# GreenLine: Hardware-Plan

**Deutsch** | [English](hardware.md)

Dies ist ein funktionierender Hardware-Weg für die ersten günstigen Geräte.
Preise und Verfügbarkeit ändern sich oft; vor der Bestellung prüfen.

Welcher Stationstyp an welche Produktionsposition kommt, steht in
[hardware-stations.de.md](hardware-stations.de.md).

## Empfohlener erster Weg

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

## Prototyp-Stückliste

### Pi-Referenzgerät

| Teil | Anz. | Hinweise |
| --- | ---: | --- |
| Raspberry Pi Zero 2 W | 1 | Linux-Referenz-Client; laut offizieller Produktseite 65 mm × 30 mm, Preisklasse um 15 $, mit WLAN. |
| USB-Audio-Stick oder Pi-kompatibles I2S-Audio-HAT | 1 | Nach Headset-Anschluss wählen; USB ist für die Inbetriebnahme am schnellsten. |
| Taster für PTT | 1 | Schließer, zwischen GPIO und Masse. |
| Taster für dedizierte Wege | 2–4 | Regie, PA, Reservekanal. |
| Pull-up-Beschaltung | nach Bedarf | Wenn möglich interne Pull-ups nutzen; active-low ist die Standardkonfiguration. |
| 5-V-USB-Powerbank | 1 | Eine Powerbank wählen, die unter WLAN-Last stabilen Strom liefert. |
| Gehäuse | 1 | PTT, dedizierte Tasten, Headset, Ladeanschluss und Status-LEDs müssen zugänglich sein. |

### ESP32-Embedded-Gerät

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

## Tastenlayout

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

## Anforderungen an Audio und Mechanik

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

## Offene Entscheidungen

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

## Freigabe-Hürde für die Inbetriebnahme

Ernsthafte Opus-Optimierung auf dem ESP32 erst beginnen, wenn:

- Audio-Ein- und Ausgang mit `pcm48` zuverlässig funktionieren und die
  Qualität des `pcm16`-Fallbacks entweder akzeptiert oder über GOU-85
  verbessert ist.
- WLAN-Empfang und -Senden mit abgeschaltetem Energiesparmodus stabil sind.
- PSRAM-Puffer die Mikrofon- und Jitter-Warteschlangen aufnehmen.
- Die CPU-Reserve gemessen ist: erst für PCM, dann für Opus-Dekodierung, dann
  für Opus-Kodierung.
- Physische PTT und eine dedizierte Taste zuverlässig funktionieren.
