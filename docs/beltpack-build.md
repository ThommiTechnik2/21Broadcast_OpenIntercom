# Beltpack-Bau (ESP32) / Beltpack Build (ESP32)

[Deutsch](#deutsch) | [English](#english)

## Deutsch

**Status: Planung.** Noch nichts gemessen, gelötet oder gedruckt. Diese Seite
sammelt den Stand, damit der Bau später nahtlos weitergehen kann. Preise sind
grobe Richtwerte und vor der Bestellung zu prüfen.

Grundlage ist die vorhandene ESP32-Firmware unter
[`clients/esp32`](../clients/esp32/README.md): PTT, Tasten A–D, Antwort-Taste
und ein 1,54"-ST7789-Display werden dort bereits unterstützt. Allgemeiner
Hardware-Plan: [hardware.md](hardware.md#deutsch).

### Stückliste pro Beltpack

#### Elektronik

| Teil | Anz. | Hinweis | ca. € |
|---|---:|---|---:|
| Ai-Thinker ESP32 Audio Kit V2.2 (ESP32-A1S) | 1 | **Nur mit ES8388-Codec**, nicht AC101. Am Chip bzw. auf Fotos prüfen. | 15–25 |
| 1,54"-IPS-TFT, ST7789, 240×240, SPI | 1 | Von der Firmware unterstützt. In der Sonne schwer lesbar: tief einbauen, Blende vorsehen. | 8–15 |
| Li-Ion-Zelle 18650 mit Schutzschaltung, ~3000 mAh | 2 | Markenzellen. | 2× 6–8 |
| Akkuhalter 2× 18650, parallel | 1 | | 3 |
| USB-C-Lade- und 5-V-Boost-Modul (z. B. Adafruit PowerBoost 1000C) | 1 | Laden und Betrieb gleichzeitig. Billige IP5306-Module schalten bei wenig Last ab. | 10–25 |
| Ein/Aus-Schalter mit Schutz gegen versehentliches Ausschalten | 1 | | 3–8 |
| I/O-Expander MCP23017 (Modul) | 1 | Am vorhandenen I2C-Bus des ES8388. Nötig, weil die freien GPIOs nicht reichen (siehe unten). **Braucht Firmware-Erweiterung.** | 3 |

Laufzeit grob geschätzt: 1,5–2 W Verbrauch, mit 2× 3000 mAh etwa 8–10 h.
Muss gemessen werden.

#### Tasten

| Teil | Anz. | Hinweis | ca. € |
|---|---:|---|---:|
| PTT: Edelstahltaster 19–22 mm, IP67, tastend, Schließer (z. B. Schurter MSM 19) | 1 | Mit Handschuhen bedienbar. | 8–20 |
| Tasten A–D und Antwort: Multimec 5G mit Kappen | 5 | Alternativ 16-mm-Edelstahltaster IP67. Antwort-Taste gelb. | 5× 3–6 |

#### Headset-Anschluss (Hollyland Solidcom C1 Pro Wired)

| Teil | Anz. | Hinweis | ca. € |
|---|---:|---|---:|
| LEMO-Einbaubuchse Serie 0B, 10-polig (vermutlich EGG.0B.310.CLL) | 1 | Vorher am Headset-Stecker prüfen: Polzahl, Kontaktart, Codierung. Kompatible Buchsen ab ~10 €, Original 40–80 €. | 10–80 |
| Widerstand 2,2 kΩ | 2 | Mic-Speisung P+ und N−. | |
| Folienkondensator 1 µF | 2 | Koppelkondensatoren im Mic-Weg. | |
| Widerstand 330 Ω – 1 kΩ | 2 | Vorwiderstände für die Headset-LED. | |
| Stereo-Poti 10 kΩ log. mit Drehknopf | 1 | Lautstärke analog im Hörweg, ohne Firmware-Änderung. | 5 |

#### Gehäuse und Kleinteile

- 3D-Druck in **PETG** (offener Drucker) oder **ASA** (geschlossener Bauraum),
  kein PLA. Form: hochkant, Display oben, PTT und Tasten vorne, LEMO unten,
  Gürtelclip hinten. Optional ein Tischständer.
- Das Gehäuse wird als parametrisches **OpenSCAD-Modell** gezeichnet, sobald
  die Teile da und ausgemessen sind.
- Gewindeeinsätze M3 zum Einschmelzen, M3-Schrauben
- Gürtelclip (Edelstahl-Federclip)
- Fenster fürs Display (Plexiglas oder Polycarbonat)
- 10-kΩ-Pull-ups für die reinen Eingänge GPIO 34/36/39
- Litze, Schrumpfschlauch, Lochraster, Steckverbinder

### LEMO-Belegung des Headsets

Laut Handbuch des Hollyland Solidcom C1 Pro Hub (Seite DE-3). Die Zeichnung
dort zeigt die **Buchse am Hub von vorne**. Am Stecker ist die Belegung
gespiegelt.

| Pin | Signal | Geplante Verwendung |
|---:|---|---|
| 1 | SPK+ | Hörer, vom Kopfhörerausgang des ES8388 |
| 2 | SPK− | Hörer, auf Masse |
| 3 | ENC | Unklar, erst messen |
| 4 | RGB-B | Vermutlich Zweifarb-LED → Ruf/Tally am Headset |
| 5 | RGB-A | Vermutlich Zweifarb-LED → Ruf/Tally am Headset |
| 6 | MUTE | Vermutlich Mikrofon-Stummschalter → Eingang |
| 7 | MIC1 P+ | Sprechmikrofon (Elektret), differenziell auf ES8388 |
| 8 | MIC1 N− | Sprechmikrofon (Elektret), differenziell auf ES8388 |
| 9 | MIC2+ | Vermutlich Umgebungsmikrofon für ENC, vorerst frei |
| 10 | GND | Masse |

### Messungen vor dem Löten

Mit dem Multimeter am Stecker des Headsets, **keine Spannung auf unbekannte
Pins geben**:

- [ ] Polzahl, Kontaktart und Codierung des Steckers → passende Buchse
- [ ] Widerstand SPK+ ↔ SPK−: Impedanz der Hörkapsel
- [ ] Diodentest RGB-A ↔ RGB-B in beide Richtungen: Zweifarb-LED?
- [ ] Durchgang MUTE ↔ GND, Mikrofon an und stumm: Schalterlogik
- [ ] ENC ↔ GND, dabei Tasten am Headset drücken
- [ ] Diodentest an MIC1 P+/N− und MIC2+: Polarität der Elektretkapseln

### Offene Punkte

- **Pin-Budget:** 6 Taster, 6 Display-Leitungen, MUTE und 2 LED-Leitungen
  ergeben etwa 15 GPIOs. Das ist auf dem Audio Kit zu viel. Plan: Tasten,
  MUTE und LED über einen MCP23017 am I2C-Bus. Die Firmware unterstützt das
  noch nicht.
- Reicht der Kopfhörerausgang des ES8388 für die Hörkapsel? Hängt von der
  gemessenen Impedanz ab.
- Mic-Pegel und PGA-Einstellung mit den Capture-Health-Pegeln im Admin
  einstellen.
- Laufzeit mit aktivem WLAN messen.

## English

**Status: planning.** Nothing has been measured, soldered or printed yet. This
page records the current state so the build can continue later. Prices are
rough and must be checked before ordering.

The build is based on the existing ESP32 firmware in
[`clients/esp32`](../clients/esp32/README.md), which already supports PTT,
buttons A–D, a reply button and a 1.54" ST7789 display. General hardware plan:
[hardware.md](hardware.md#english).

### Parts per Beltpack

#### Electronics

| Part | Qty | Note | approx. € |
|---|---:|---|---:|
| Ai-Thinker ESP32 Audio Kit V2.2 (ESP32-A1S) | 1 | **ES8388 codec only**, not AC101. Check the chip or photos. | 15–25 |
| 1.54" IPS TFT, ST7789, 240×240, SPI | 1 | Supported by the firmware. Hard to read in sunlight: recess it, add a hood. | 8–15 |
| Protected 18650 Li-ion cell, ~3000 mAh | 2 | Brand-name cells. | 2× 6–8 |
| 2× 18650 holder, parallel | 1 | | 3 |
| USB-C charge and 5 V boost module (e.g. Adafruit PowerBoost 1000C) | 1 | Charge while running. Cheap IP5306 modules shut off at low load. | 10–25 |
| Power switch guarded against accidental switch-off | 1 | | 3–8 |
| MCP23017 I/O expander (module) | 1 | On the ES8388's existing I2C bus. Needed because free GPIOs run out (see below). **Needs a firmware extension.** | 3 |

Rough runtime estimate: 1.5–2 W draw, about 8–10 h with 2× 3000 mAh. To be
measured.

#### Buttons

| Part | Qty | Note | approx. € |
|---|---:|---|---:|
| PTT: 19–22 mm stainless pushbutton, IP67, momentary, NO (e.g. Schurter MSM 19) | 1 | Usable with gloves. | 8–20 |
| Buttons A–D and reply: Multimec 5G with caps | 5 | Alternatively 16 mm stainless IP67 buttons. Reply button yellow. | 5× 3–6 |

#### Headset Connector (Hollyland Solidcom C1 Pro Wired)

| Part | Qty | Note | approx. € |
|---|---:|---|---:|
| LEMO 0B series panel socket, 10 pin (probably EGG.0B.310.CLL) | 1 | Check the headset plug first: pin count, contact type, keying. Compatible sockets from ~€10, original €40–80. | 10–80 |
| 2.2 kΩ resistor | 2 | Mic bias for P+ and N−. | |
| 1 µF film capacitor | 2 | Coupling capacitors in the mic path. | |
| 330 Ω – 1 kΩ resistor | 2 | Series resistors for the headset LED. | |
| 10 kΩ log stereo pot with knob | 1 | Analog volume in the earpiece path, no firmware change. | 5 |

#### Enclosure and Small Parts

- 3D print in **PETG** (open printer) or **ASA** (enclosed printer), not PLA.
  Shape: upright, display on top, PTT and buttons on the front, LEMO at the
  bottom, belt clip on the back. Optional desk stand.
- The enclosure will be drawn as a parametric **OpenSCAD model** once the
  parts have arrived and been measured.
- M3 heat-set inserts, M3 screws
- Belt clip (stainless spring clip)
- Display window (acrylic or polycarbonate)
- 10 kΩ pull-ups for the input-only pins GPIO 34/36/39
- Wire, heat shrink, perfboard, connectors

### Headset LEMO Pinout

From the Hollyland Solidcom C1 Pro Hub manual (page DE-3). The drawing there
shows the **hub socket from the front**. On the plug the layout is mirrored.

| Pin | Signal | Planned use |
|---:|---|---|
| 1 | SPK+ | Earpiece, from the ES8388 headphone output |
| 2 | SPK− | Earpiece, to ground |
| 3 | ENC | Unknown, measure first |
| 4 | RGB-B | Probably a bicolor LED → call/tally on the headset |
| 5 | RGB-A | Probably a bicolor LED → call/tally on the headset |
| 6 | MUTE | Probably the mic mute switch → input |
| 7 | MIC1 P+ | Talk mic (electret), differential into the ES8388 |
| 8 | MIC1 N− | Talk mic (electret), differential into the ES8388 |
| 9 | MIC2+ | Probably the ambient mic for ENC, unused for now |
| 10 | GND | Ground |

### Measurements Before Soldering

With a multimeter on the headset plug. **Do not apply voltage to unknown
pins**:

- [ ] Pin count, contact type and keying of the plug → matching socket
- [ ] Resistance SPK+ ↔ SPK−: earpiece impedance
- [ ] Diode test RGB-A ↔ RGB-B in both directions: bicolor LED?
- [ ] Continuity MUTE ↔ GND with mic on and muted: switch logic
- [ ] ENC ↔ GND while pressing the headset buttons
- [ ] Diode test on MIC1 P+/N− and MIC2+: electret capsule polarity

### Open Points

- **Pin budget:** 6 buttons, 6 display lines, MUTE and 2 LED lines need about
  15 GPIOs, too many for the Audio Kit. Plan: buttons, MUTE and LED through an
  MCP23017 on the I2C bus. The firmware does not support this yet.
- Is the ES8388 headphone output strong enough for the earpiece? Depends on
  the measured impedance.
- Set mic level and PGA using the capture health levels in the admin.
- Measure runtime with WLAN active.
