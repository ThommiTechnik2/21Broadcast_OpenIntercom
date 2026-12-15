# Bauplan: Beltpack, Antenne und Antennen-Seite

**Status: Entwurf, 15.12.2026.** Nichts gekauft, gemessen oder gedruckt. Preise
sind grobe Schätzungen. Mit **(prüfen)** markierte Angaben vor dem Löten am
echten Board oder im Schaltplan kontrollieren.

## 1. Gesamtbild

```text
Headset ── Beltpack ))) DECT NR+ ((( Antenne ── Ethernet/PoE ── Switch ── GreenLine-Server
```

- **Beltpack:** Der ESP32 macht Audio, Tasten und Display. Als Funk dient zuerst
  sein WLAN, später ein Nordic nRF9151 für DECT NR+.
- **Antenne:** Reicht Pakete zwischen Funk und Netzwerk durch. Sie mischt kein
  Audio. Jedes Beltpack bleibt am Server ein eigener Teilnehmer, Routing und
  Rechte bleiben also, wie sie sind.
- **Solange die Beltpacks WLAN nutzen**, ist ein normaler Access Point die
  Funkstrecke. Die eigene Antenne überträgt erst mit DECT NR+ Audio. Ihr
  Netzwerkteil, das Display und die Server-Seite lassen sich aber vorher bauen.

### Etappen

| Etappe | Inhalt | Hängt ab von |
|---|---|---|
| 1 | Beltpack mit WLAN auf dem Tisch | nur Teilekauf |
| 2 | Antennen-Kopf ohne Funk: PoE, Display, Server-Seite | nur Teilekauf |
| 3 | Funktest mit zwei nRF9151 DK | Firmware von Nordic |
| 4 | Audio über DECT NR+, ein Beltpack, eine Antenne | Ergebnis aus 3 |
| 5 | Mehrere Beltpacks, mehrere Antennen, Roaming | Ergebnis aus 4 |
| 6 | Eigene Platine, kompaktes Gehäuse | Ergebnis aus 5 |

## 2. Beltpack

### Teile

| Baugruppe | Teil | ca. € |
|---|---|---:|
| Hauptboard | Ai-Thinker ESP32 Audio Kit V2.2, **nur mit ES8388** | 15–25 |
| Display | 1,54" IPS, ST7789, 240×240, SPI | 8–15 |
| PTT | Edelstahltaster 19 mm, tastend, Schließer | 8–20 |
| A–D, Reply | 5 Taster, 12 mm Einbau, Reply gelb | 15–30 |
| Lautstärke | Stereo-Poti 10 kΩ log., im Hörweg | 5 |
| Akku | 2× 18650 mit Schutzschaltung, parallel, plus Halter | 15–19 |
| Laden und 5 V | Modul mit Laden während des Betriebs, z. B. PowerBoost 1000C | 10–25 |
| Akkuanzeige | MAX17048-Modul am I2C-Bus | 5–8 |
| Schalter | gegen versehentliches Ausschalten geschützt | 3–8 |
| Headset | XLR-4-Einbaustecker (Standard) oder LEMO 0B | 5–10 / 10–80 |
| Gehäuse | Filament, M3-Einsätze, Schrauben, Clip, Scheibe | 10–15 |
| **Summe mit XLR-4** | | **ca. 100–180** |

Später für DECT NR+: ein nRF9151-Board (das DK lag bei 79.98 CHF ohne MWST) und
ein I/O-Expander MCP23017 für ca. 3 €.

### Pinbelegung Etappe 1 (prüfen)

So reichen die Pins **ohne Firmware-Umbau**, nur über `tools/esp32 menuconfig`.

| Funktion | GPIO | Hinweis |
|---|---:|---|
| Display MOSI / SCLK / CS | 23 / 18 / 5 | Board-Tasten an diesen Pins nicht benutzen |
| Display DC / Licht | 19 / 22 | |
| Display Reset | – | `-1` einstellen, Leitung an den Board-Reset (EN) |
| PTT | 13 | |
| A / B / C / D | 14 / 15 / 4 / 2 | SD-Karten-Pins: keine SD-Karte, DIP-Schalter passend stellen |
| Reply | 36 | nur Eingang, externer Pull-up 10 kΩ nach 3,3 V |
| Akkuanzeige | 33 / 32 | vorhandener I2C-Bus (SDA / SCL) |

Alle Taster schalten gegen Masse. Beim Flashen und Einschalten keine Taste
drücken: GPIO 2, 5 und 15 beeinflussen den Bootvorgang. GPIO 12 bleibt frei, er
kann das Booten verhindern.

**Ab Etappe 4** wandern die Taster auf den MCP23017 am I2C-Bus (Interrupt an
GPIO 36). Die Pins 13, 14, 15, 2 und 4 werden dann frei für SPI zum nRF9151.
Das braucht eine Firmware-Erweiterung, bietet aber Platz für Tasten E und F,
Headset-Mute und Ruf-LED.

### Headset

Die Headset-Buchse sitzt auf einer **wechselbaren Platte**. So legst Du Dich
noch nicht fest.

| XLR-4-Pin | Übliche Belegung (am Headset prüfen) |
|---:|---|
| 1 | Mikrofon Masse |
| 2 | Mikrofon Signal |
| 3 | Hörer Masse |
| 4 | Hörer Signal |

- **Elektret-Mikrofon:** braucht Speisung über einen Widerstand, etwa 2,2 kΩ.
- **Dynamisches Mikrofon:** liefert nur wenige mV. Wahrscheinlich ist ein kleiner
  Vorverstärker vor dem ES8388 nötig.
- Reicht der Kopfhörerausgang nicht, kommt ein kleiner Verstärker dazu.
- Belegung und Messliste für LEMO: [beltpack-build.md](beltpack-build.md#deutsch).

### Akku

- Geschätzt 1,5–2 W Verbrauch, also etwa 8–10 h. Mit DECT NR+ neu messen.
- Zellen vor dem Parallelschalten auf **gleiche Spannung** laden, sonst fließen
  hohe Ausgleichsströme. Sicherung in die Plusleitung.
- Nie unbeaufsichtigt laden, solange das Gerät ein Prototyp ist.

### Gehäuse

Datei: [hardware/beltpack.scad](../hardware/beltpack.scad). Außen 84 × 150 × 48 mm,
Display oben, darunter A–D, unten PTT und Reply. Oben Lautstärke, USB-C und
Schalter, unten die Headset-Platte, hinten der Clip.

Das nRF9151 DK passt **nicht** hinein. Es ist nur für den Labortest. Für
Etappe 4 wird ein kompaktes nRF9151-Board oder eine eigene Platine gebraucht.

## 3. Antenne

### Teile

| Baugruppe | Teil | ca. € |
|---|---|---:|
| Netzwerk | Waveshare ESP32-S3-ETH **mit PoE-Modul** (IEEE 802.3af) | 20–35 |
| Funk (ab Etappe 3) | nRF9151 DK (interne Antenne) oder **SMA DK** (externe Antenne) | 80–150 |
| Display | 1,54" ST7789, wie beim Beltpack | 8–15 |
| Anzeige | 3 LEDs 5 mm mit Vorwiderständen | 2 |
| Gehäuse | Filament, Schrauben, Scheibe | 10–15 |
| **Summe** | | **ca. 120–220**, ohne Funk ca. 40–70 |

### Aufbau

```text
PoE-Switch ── RJ45 ── ESP32-S3-ETH ──┬── SPI ── Display
                         │ 5 V       ├── GPIO ── 3 LEDs
                         └───────────┴── SPI/UART + Reset ── nRF9151 ── Antenne 1,9 GHz
```

- Ein Kabel für Daten und Strom. 802.3af liefert am Gerät bis zu 12,95 W, das
  PoE-Modul kann weniger **(prüfen)**. Erwarteter Bedarf: unter 3 W.
- **Nie PoE und USB gleichzeitig** anschließen, solange nicht klar ist, ob das
  PoE-Modul galvanisch getrennt ist. Das DK darf ebenfalls nur aus einer Quelle
  gespeist werden.
- Pegel zwischen ESP32 (3,3 V) und nRF9151 DK (einstellbare IO-Spannung)
  angleichen **(prüfen)**.
- Den Reset des nRF9151 an den ESP32 legen, damit die Antenne einen hängenden
  Funkchip selbst neu startet.

### Display

```text
┌──────────────────────┐
│ HALLE NORD           │  Name, im Admin vergeben
│ ● VERBUNDEN          │  grün / gelb / rot
│ Server  GreenLine    │
│ Funk    OK           │
│ Beltpacks  3         │
│ 192.168.1.41         │
└──────────────────────┘
```

| Zustand | Anzeige | Bedeutung |
|---|---|---|
| Verbunden | grün | Server und Funk in Ordnung |
| Funkmodul gestört | gelb | Server da, Funkchip antwortet nicht oder sendet nicht |
| Nicht angebunden | rot | Netz da, Server nicht erreichbar |
| Kein Netzwerk | rot, blinkend | PoE da, aber keine IP-Adresse |
| Nicht freigegeben | blau | Antenne ist neu und wartet auf Freigabe im Admin |

Die drei LEDs zeigen Netz, Server und Funk auch aus der Entfernung.

### Gehäuse

Datei: [hardware/antenna.scad](../hardware/antenna.scad). Außen 110 × 170 × 45 mm,
Rückseite mit VESA-75-Lochbild für Wand, Stativ oder Traverse. RJ45 unten,
zwei SMA-Durchführungen oben, Lüftungsschlitze seitlich.

- Kein Filament mit Carbonfaser und kein Metalldeckel vor der Antenne, beides
  dämpft den Funk.
- Auf der Traverse immer mit Sicherungsseil. Ein gedrucktes Gehäuse allein ist
  keine zugelassene Befestigung über Personen.

### Funk: was der Test zeigen muss

- Der DECT-NR+-Rahmen dauert 10 ms und hat 24 Zeitschlitze. Bei einem Schlitz
  je Richtung wären rechnerisch höchstens **12 Beltpacks pro Antenne und
  Träger** möglich. Steuerdaten, Reserven und Wiederholungen senken das.
  Planungsziel für den ersten Aufbau: 4.
- Unser Opus-Sprachprofil braucht etwa 40 Byte Audio plus 17 Byte Kopf je 10 ms.
  Ob das sicher in einen Schlitz passt, hängt von der Modulation ab.
- Messen: Paketverlust, Latenz, Reichweite mit Körperabschattung, Verhalten neben
  vorhandenen DECT-Anlagen.
- Für Roaming müssen die Antennen zeitlich synchron laufen. Das ist der
  schwierigste Teil und kommt zuletzt.

**Zulassung:** In Europa liegt DECT bei 1880–1900 MHz. Ein Entwicklungsboard ist
kein zugelassenes Endgerät. Vor dem Einsatz auf Produktionen klären, was für
Selbstbau in der Schweiz (BAKOM) und der EU gilt, auch wegen Sendeleistung und
Gewinn externer Antennen.

## 4. Antennen im Admin

**Status: im Server eingebaut**, bisher nur mit simulierten Antennen getestet.
Antennen haben eine eigene Liste. Sie sind keine Sprechteilnehmer und tauchen
nicht bei den Clients auf.

- **Übersicht:** Kachel „Antennen 3 / 4“. Offline, Funkstörung und wartende
  Freigaben stehen auch unter „Warnungen“.
- **Seite `/admin/antennas/`:** Name, Ort, Status, Funk, Beltpacks, IP, zuletzt
  gesehen, Firmware. Aktionen: Freigeben, Ablehnen, Blinken lassen,
  Bearbeiten, Löschen.

| Status im Admin | Bedeutung |
|---|---|
| verbunden | Server und Funk in Ordnung |
| Funkmodul gestört | Antenne da, Funkchip meldet Störung oder einen unbekannten Zustand |
| kein Funkmodul | Antennen-Kopf ohne Funkmodul (Etappe 2) |
| offline | seit über 6 s keine Meldung |
| wartet auf Freigabe | neu, muss freigegeben werden |

### Protokoll für die Firmware

Die Antenne verbindet sich mit dem Steuer-WebSocket (Port 40001) und schickt
alle 2 s:

```json
{
  "type": "antenna_status",
  "report": {
    "antenna_uid": "feste Geräte-ID",
    "firmware": "0.1.0",
    "uptime_s": 5230,
    "ip": "192.168.1.41",
    "radio": { "state": "ok", "last_rx_ms": 12, "temperature_c": 41.0 },
    "beltpacks": [{ "client_uid": "…", "rssi_dbm": -58, "loss_percent": 0.2 }]
  }
}
```

`radio.state` ist `ok`, `fault` oder `not_installed`. Pflicht ist nur
`antenna_uid`. Der Server antwortet jedes Mal mit allem, was aufs Display gehört:

```json
{ "type": "antenna", "enrollment": "enrolled", "name": "Halle Nord", "location": "Traverse links", "identify": false }
```

Bei `identify: true` blinken Display und LEDs.

**`ok` heißt:** Der Funkchip antwortet, seine Firmware läuft und er sendet. Ob
wirklich ein Signal herauskommt, zeigt erst ein verbundenes Beltpack oder eine
zweite Antenne, die es empfängt.

### Ohne Hardware testen

```sh
cargo run -p server
node tools/antenna-sim.mjs --count 3
```

Im Simulator: `1`–`9` Antenne wählen, `f` Funkstörung, `o` offline, `q` Ende.
Simulierte Antennen danach im Admin mit „Delete“ entfernen.

Es fehlt noch die Firmware der Antenne (`clients/antenna-esp32/`).

## 5. Gehäuse anpassen und drucken

1. OpenSCAD von <https://openscad.org> installieren und die Datei öffnen.
2. Alle mit `MESSEN` markierten Werte am echten Teil nachmessen und eintragen.
3. Oben bei `part` das Teil wählen, mit F6 rendern, mit F7 als STL exportieren.
4. Zuerst nur die Headset-Platte drucken. Sie ist schnell fertig und zeigt, ob
   Löcher und Spiel passen.

Material: PETG, oder ASA für Einsätze in der Sonne. Kein PLA. Die Front liegt auf
dem Druckbett. Halterungen für die Platinen fehlen noch, weil deren Lochabstände
erst am Teil gemessen werden.

## 6. Einkauf für den Start

**Jetzt sinnvoll (Etappen 1 und 2):** 1× ESP32 Audio Kit, 2× Display, 6 Taster,
1× Poti, 1× ESP32-S3-ETH mit PoE-Modul, ein einfaches Headset. Strom für das
Beltpack kommt zuerst per USB.

**Noch warten:** Akku und Ladeteil (nach der Verbrauchsmessung), LEMO-Buchse,
nRF9151 DKs (erst wenn Nordic Firmware und Lizenz bestätigt), alle Teile in
Stückzahl.

## Quellen

- [ESP32-S3-ETH, Waveshare](https://docs.waveshare.com/ESP32-S3-ETH)
- [Schaltplan ESP32 Audio Kit V2.2](https://docs.ai-Thinker.com/_media/esp32-audio-kit_v2.2_sch.pdf)
- [nRF9151 DK](https://docs.nordicsemi.com/bundle/ug_nrf9151_dk/page/UG/nrf91_DK/intro.html),
  [nRF9151 SMA DK](https://www.nordicsemi.com/Products/Development-hardware/nRF9151-SMA-DK)
- [DECT-NR+-Firmware, Kompatibilität](https://docs.nordicsemi.com/r/bundle/comp_matrix_nrf9151/page/comp/nrf9151/nrf9151_dect_nr_fw.html)
