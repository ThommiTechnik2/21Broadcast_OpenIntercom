# ESP32-A1S-Audio-Kit-Client / ESP32-A1S Audio Kit Client

[Deutsch](#deutsch) | [English](#english)

## Deutsch

Dies ist das erste ESP-IDF-Firmware-Ziel für `GOU-59`, ausgelegt auf das
Board Ai-Thinker ESP32 Audio Kit V2.2 / ESP32-A1S mit dem Codec ES8388.

Die ESP32-Firmware enthält derzeit:

- WLAN im Station-Modus.
- WebSocket-Steuernachrichten `hello`, `config` beim Start, `config_update`,
  `talk`, `button`, `ack_alert`, `direct_call`, Capture-Health und `ping`.
- UDP-v2-Audiopakete mit `pcm16`, `pcm24`, `pcm48` oder optional Mono-Opus.
- Empfang des gemischten Audios und Wiedergabe über den ES8388 mit dem alten
  ESP-IDF-I2S-Treiber.
- Mikrofonaufnahme über den ES8388 mit dem alten ESP-IDF-I2S-Treiber und
  Senden an die wirksamen regulären bzw. Tasten-Routen.
- Reguläre PTT per GPIO, vier angekündigte dedizierte Tasten A–D und eine
  separate Antwort-/Ruf-Taste zum Sprechen bei gedrückter Taste.
- Optionales 1,54-Zoll-SPI-TFT ST7789 mit 240×240 Pixeln, um 90 Grad gedreht,
  für Status, Rufe, Tastenbeschriftungen und Geräteidentität.
- WLAN-Energiesparmodus wird nach dem Verbinden abgeschaltet.
- Jitter-Buffer für die Wiedergabe, bevorzugt im PSRAM.
- Lokale Töne für „verbindet/verbindet neu“, „verbunden“ und „getrennt“ mit
  einstellbarer Lautstärke.

Der Hardware-Weg des ES8388 steht fest auf `48 kHz`, `16 Bit`, Stereo,
Philips-/Standard-I2S mit MCLK. Die Wahl des Netzwerk-Codecs ist reine
Software-Umrechnung: `pcm16` sendet/empfängt 16-kHz-Pakete, `pcm24`
24-kHz-Pakete, und `pcm48` bleibt nativ beim Hardware-Weg. Opus nutzt auf dem
ESP32 derzeit das Standard-Sprachprofil mit 24 kHz; ESP32-Clients auf
`speech_24_standard` lassen, bis die Profilumschaltung in der Firmware umgesetzt
und auf der Hardware geprüft ist.

Die Firmware nutzt derzeit die alte ESP-IDF-I2S-API (`driver/i2s.h`), weil das
der zuletzt bekannt funktionierende Weg für dieses Board ist. Für die
Registersteuerung und die Erkennung des ES8388 nutzt sie dagegen die neue
I2C-Master-API (`driver/i2c_master.h`).

### Standardwerte für das Ai-Thinker ESP32 Audio Kit V2.2

Die Standardwerte in `main/Kconfig.projbuild` passen zum üblichen
ES8388-Layout der V2.2:

| Signal | GPIO |
| --- | ---: |
| I2C SDA | 33 |
| I2C SCL | 32 |
| I2S MCLK | 0 |
| I2S BCLK | 27 |
| I2S LRCK/WS | 25 |
| I2S DOUT | 26 |
| I2S DIN | 35 |
| Freigabe Lautsprecherverstärker | 21 |

Beim Booten fragt die Firmware vor der ES8388-Initialisierung den I2C-Bus ab
und protokolliert jedes Gerät, das antwortet. Ein normales ES8388-Board sollte
unter `0x10` antworten. AC101-Boards antworten meist unter `0x1a`; ist diese
Adresse vorhanden, schreibt die Firmware eine deutliche Warnung, weil dieses
Ziel derzeit nur den ES8388 unterstützt. Fehlt `0x10`, hält die Firmware vor
der Audio-Initialisierung an. So wird ein AC101-Board oder eines mit falschen
Pins nicht für ein defektes ES8388-Setup gehalten. Die zuverlässigste
physische Prüfung ist trotzdem die Beschriftung auf dem Codec-Chip bzw.
-Modul: Ai-Thinker hat ESP32-A1S-/Audio-Kit-Varianten mit AC101 und mit ES8388
unter ähnlicher V2.2-Bezeichnung verkauft.

Der Audio-Hardware-Weg ist für die Inbetriebnahme bewusst festgelegt:

- Die ES8388-Steuerung ist eine lokale, manuelle Registersequenz, die dem
  alten Inbetriebnahme-Weg entspricht.
- I2S ist im Philips-/Standardformat, 48 kHz, 16 Bit, Stereo, mit aktivem
  MCLK. Das entspricht der gespeicherten alten Konfiguration aus der Zeit, als
  die Firmware funktionierte.
- Codec-Änderungen vom Server konfigurieren weder I2S neu noch schreiben sie
  das ES8388-Format neu.
- Beim normalen Start erklingt während des Verbindens derselbe weiche
  Wiederverbindungston wie im getrennten Zustand. Im Normalmodus gibt es keinen
  eigenen direkten I2S-Bootton.
- `Speaker/headphone output enable polarity`: Polarität von GPIO21 beim
  Freigeben des Board-Ausgangs. Schreibt `output-test` volle Ton-Frames, sieht
  das Auslesen des ES8388 korrekt aus und bleiben die Kopfhörer trotzdem still,
  die umgekehrte Polarität probieren.
- `Audio TX packet queue length`: kodierte Mikrofonpakete, die auf den
  Netzwerk-Task warten. Ist die Warteschlange voll, verwirft die Aufnahme
  Pakete, statt den Audio-Kern zu blockieren. Das schützt die
  Headset-Wiedergabe vor Hängern beim WLAN-Senden.
- `UDP task stack size`: Stack für den Netzwerk-Task zum Senden/Empfangen. Bei
  `pcm48` und aktiver Steuer-Telemetrie auf `8192` oder höher lassen.
- Die eingecheckte `sdkconfig.defaults` wählt die große Single-App-Partition
  und aktiviert Opus. Die erzeugte lokale `sdkconfig` wird ignoriert, damit
  Labor-WLAN, Server- und Pin-Einstellungen nicht committet werden.

Aktuelle Prüfung der App-Größe mit ESP-IDF 5.4, große Single-App-Partition
`0x177000`:

| Opus | ST7789 | App-Größe | Freie App-Partition |
|---|---|---:|---:|
| aktiv | inaktiv | `0x11c620` | `0x5a9e0` (24 %) |
| aktiv | aktiv, Beispiel-Pins | `0x125310` | `0x51cf0` (22 %) |
| inaktiv | aktiv, Beispiel-Pins | `0xf6c30` | `0x803d0` (34 %) |
| inaktiv | inaktiv | `0xee1a0` | `0x88e60` (37 %) |

Der Speicherdruck zur Laufzeit wird in `capture_health.memory` gemeldet,
darunter gesamter freier/minimaler Heap, freier interner Heap, größter interner
Block, freier PSRAM-Heap und größter PSRAM-Block. Ist die ST7789-Oberfläche
aktiv, belegt ihr RGB565-Framebuffer mit 240×240 Pixeln `115200` Byte. Er
liegt bevorzugt im PSRAM, weicht sonst auf den allgemeinen 8-Bit-Heap aus und
meldet `display.framebuffer_in_psram` sowie `display.framebuffer_bytes`.

Die ES8388-Initialisierung ist eine lokale, alte Registersequenz. `output-test`
ist der saubere lokale Test von ES8388, I2S und PA-Routing; der normale Start
spielt keinen eigenen Boot-Testton.

Die Firmware kennt kein eigenes Gerät „Kopfhörerbuchse“. Sie schreibt
Stereo-PCM in den DAC des ES8388 und schaltet die Codec-Ausgangspaare ein, die
das Board auf den Kopfhörer- bzw. Lautsprecherweg verdrahtet haben kann. In
`output-test` schaltet die Firmware jetzt ausdrückliche Profile durch:
Community-Aux/Kopfhörer, Community-Lautsprecher/line1, ADF-alle-Ausgänge sowie
GPIO21 fest high/low. Das Aux-/Kopfhörerprofil nutzt die von der Community
gemeldeten Registerwerte für ESP32-A1S V2.2: `DACPOWER=0x0c`, OUT2-Lautstärke
bei `0x21` und OUT1 stumm. Das Log gibt vor jeder Drei-Ton-Folge das aktive
Profil aus. Das erste hörbare Profil zeigt also, welchen Ausgangsweg Deine
Board-Revision nutzt.

Bleibt die Wiedergabe bei Deiner Board-Revision stumm, die aufgedruckte
Platinenrevision prüfen und über `idf.py menuconfig` die alternativen
DOUT-/LRCK-Pins probieren, die für einige A1S-V2.2-Varianten gemeldet wurden.

GPIO34 bis GPIO39 sind reine Eingänge und haben keine internen Pull-ups.
Verwendest Du einen dieser Pins für PTT oder eine dedizierte Taste, einen
externen Pull-up verdrahten. Die Firmware schreibt dann eine Warnung, statt den
internen Pull-up des ESP32 zu aktivieren.

### Bauen und Flashen

Den Wrapper des Repos aus dem Hauptordner nutzen:

```sh
tools/esp32 setup
tools/esp32 doctor
tools/esp32 menuconfig
tools/esp32 build
tools/esp32 flash-monitor /dev/cu.usbserial-XXXX
```

Der ESP-IDF-Monitor lässt sich normalerweise nicht mit `Ctrl+C` beenden. Mit
`Ctrl+]` verlässt Du den seriellen Monitor. Ist das mit Deinem
Tastaturlayout umständlich, öffnest Du die Monitor-Hilfe mit `Ctrl+T` und dann
`Ctrl+H`.

Meldet `idf.py`, dass `build/` kein CMake-Build-Ordner ist, den veralteten,
halb fertigen Build-Ordner entfernen und erneut versuchen:

```sh
tools/esp32 reset-build
tools/esp32 menuconfig
```

In `menuconfig` einstellen:

- `Intercom ESP32 Client -> Wi-Fi SSID`
- `Intercom ESP32 Client -> Wi-Fi password`
- `Intercom ESP32 Client -> Intercom server host or IP`
- `Intercom ESP32 Client -> Client user ID`, der gewünschte numerische Alias
- `Intercom ESP32 Client -> Stable client UID override`, optional eine feste Laboridentität
- `Intercom ESP32 Client -> Audio diagnostic mode`
- `Intercom ESP32 Client -> Initial audio codec`
- `Intercom ESP32 Client -> ES8388 ADC input`
- `Intercom ESP32 Client -> ES8388 mic PGA gain`
- `Intercom ESP32 Client -> Capture channel`
- `Intercom ESP32 Client -> Playback jitter buffer frames`
- `Intercom ESP32 Client -> Playback prefill frames after underrun`
- `Intercom ESP32 Client -> Playback task stack size`
- `Intercom ESP32 Client -> Capture task stack size`
- `Intercom ESP32 Client -> Speaker/headphone output enable polarity`
- `Intercom ESP32 Client -> Swap I2S LRCK/WS and data out pins`, nur wenn alle
  Routen-/Polaritätsprofile von output-test still bleiben
- optional GPIOs für PTT, die dedizierten Tasten A–D und die Antwort-/Ruf-Taste
- optional `Intercom ESP32 Client -> ST7789 display`
- optional `Intercom ESP32 Client -> Enable Opus codec support`
- optional `Intercom ESP32 Client -> ESP32 intercom task watchdog`
- optional `Intercom ESP32 Client -> Local sidetone / self-monitor`

Beim Testen von `pcm24`, `pcm48` oder Opus die Stack-Größen der Wiedergabe-
und Aufnahme-Tasks auf den Standardwerten oder höher lassen. Die Codecs mit
hoher Rate nutzen größere 10-ms-Frames als `pcm16`. Die Firmware hält die
großen Frame-Puffer zwar außerhalb des Stacks, aber die größere Stack-Reserve
lässt Platz für Aufrufe von I2S, Opus und Steuerung.

Display und Akku-Anzeige sind bewusst an die Hardware gekoppelt:

- Die Display-Unterstützung bleibt aus, bis die Pins des Bildschirms verdrahtet
  und konfiguriert sind.
- Die obere Zeile des TFT zeigt den Akku als unbekannt an. Echte
  Akkumessung ist zurückgestellt, bis die eigene Platine Spannungsteiler für
  den ADC und Signale für den Ladezustand festlegt.
- Die Standardwerte für Hardware-Pins sind Platzhalter. SPI-Pins des ST7789,
  Tasten A–D, GPIO der Antwort-/Ruf-Taste und den künftigen Akku-ADC prüfen,
  bevor ein einsatzfähiges Image gebaut wird.

Der ESP32 schickt in seinem Steuer-`hello` sowohl eine feste `client_uid` als
auch eine gewünschte numerische Benutzer-ID. `Stable client UID override` für
ausgelieferte Boards leer lassen; die Firmware erzeugt einmalig eine UUID und
speichert sie im NVS. Den Override nur für wiederholbare Labor-Images setzen,
bei denen Du bewusst eine feste Identität willst. Die Anmelderichtlinie des
Servers entscheidet, ob eine neue UID automatisch angemeldet, zur Freigabe
zurückgehalten oder abgelehnt wird, wenn sie nicht vorkonfiguriert ist.

Die Einstellung zur Vorfüllung der Wiedergabe legt fest, wie viele
UDP-Audio-Frames in der Warteschlange liegen, bevor die Wiedergabe nach dem
Start oder nach einem Puffer-Unterlauf weiterläuft. Beim Untersuchen von
Kopfhörer-Klicks den Standard `2` lassen; er fügt eine kleine feste
Verzögerung hinzu, vermeidet aber harte Übergänge von Null zu Audio. Die
Client-Health-Ansicht im Admin meldet Tiefe, Unterläufe und Überläufe der
Wiedergabe-Warteschlange des ESP32. So siehst Du, ob Klicks durch Jitter oder
durch Artefakte im Quellaudio entstehen.

### Audio-Diagnose nur in der Firmware

`Intercom ESP32 Client -> Audio diagnostic mode` nutzen, bevor Du das
Server-Routing untersuchst. Diese Modi umgehen den Server absichtlich, damit
die Admin-Konfiguration kein lokales ES8388-/I2S-Problem verdecken kann.

- `normal intercom client`: volles WLAN, WebSocket, UDP, PTT, Aufnahme,
  Wiedergabe.
- `output-test`: überspringt WLAN/Steuerung/UDP/Aufnahme/PTT und spielt
  wiederholt einen lokalen Drei-Ton-Ausgangstest über den alten I2S-/ES8388-
  Weg im festen 48-kHz-Hardwareformat.
- `capture-test`: überspringt WLAN/Steuerung/UDP/Wiedergabe/PTT, liest die
  ES8388-Aufnahme über den alten I2S-Weg und gibt einmal pro Sekunde RMS
  links/rechts/gemittelt, Spitze, DC-Offset und Übersteuerung aus.
- `local-loopback`: überspringt WLAN/Steuerung/UDP/PTT und leitet die
  gewählte Mikrofonaufnahme direkt auf die Kopfhörerwiedergabe, während die
  Aufnahmepegel ausgegeben werden.

Empfohlene Reihenfolge bei der Inbetriebnahme:

1. `output-test` wählen, bauen, flashen und auf saubere, wiederholte Töne
   hören. Bleibt es still oder knistert es nur, liegt der Fehler unterhalb
   des Intercom-Servers: physischer Ausgangsweg, PA-Weg, Buchsen-/
   Lautsprecherweg, Board-Variante oder Codec-Unterstützung.
2. `capture-test` wählen, bauen, flashen und normal sprechen. Prüfen, dass die
   Pegel links/rechts deutlich über dem Ruherauschen liegen und nicht
   übersteuern. Mit dem konfigurierten Aufnahmekanal die sauberere Seite
   wählen.
3. `local-loopback` wählen, bauen, flashen und prüfen, dass das gewählte
   Mikrofon lokal ohne Server zu hören ist.
4. Zurück auf `normal intercom client`, mit `pcm16` beginnen und `pcm48` erst
   wieder testen, wenn lokale Wiedergabe und Aufnahme nachweislich
   funktionieren.

Die Firmware gibt ausgewählte ES8388-Register nach der Codec-Initialisierung
und nach Änderungen der vom Server verwalteten ESP32-Audiokonfiguration aus.
So lässt sich der Hardware-Zustand mit der bekannt funktionierenden alten
Registertabelle vergleichen.

Dieselben Befehle stehen in diesem Ordner auch über `make` bereit:

```sh
make setup
make menuconfig
make build
make flash-monitor PORT=/dev/cu.usbserial-XXXX
```

Der Wrapper installiert ESP-IDF standardmäßig nach `~/.espressif/esp-idf` und
nutzt den Branch `release/v5.4`. Damit bleiben wir bei den ESP-IDF-5.x-APIs,
die diese erste Firmware verwendet. Mit `ESP_IDF_DIR` oder `ESP_IDF_REF`
überschreibst Du das, wenn Du schon einen eigenen Checkout hast. ESP-IDF lädt
die verwalteten Komponenten `espressif/esp_websocket_client` und
`78/esp-opus` beim ersten Build herunter.

Den Rust-Server im selben LAN starten:

```sh
cargo run -p server
```

Der ESP32 kündigt `pcm16`, `pcm24`, `pcm48` und, wenn aktiviert, Opus an. Beim
Einpegeln eines neuen Boards mit `pcm16` beginnen. Sobald die
Aufnahmepegel im Admin normale Sprache ohne Übersteuerung und mit gesunder
Reserve zur Spitze zeigen, den Codec des Clients in der Admin-Oberfläche auf
`pcm48` oder Opus umstellen. `pcm16` ist als Fallback mit geringer Bandbreite
akzeptiert und nutzt inzwischen lineare Interpolation plus leichte
FIR-Dezimierung statt Sample-Hold/Mittelung. Es klingt aber trotzdem
eingeschränkter als natives `pcm48`.

### Reihenfolge der Inbetriebnahme

1. Ohne konfiguriertes PTT-GPIO flashen und prüfen, dass der Server den Client
   als online zeigt.
2. In der Admin-Oberfläche einen Hörkanal für den ESP32 einstellen und die
   Wiedergabe prüfen.
3. Den Client-Editor im Admin öffnen und `Live Capture Health` beobachten,
   während Du im erwarteten Mikrofonabstand normal sprichst.
4. Einen regulären TX-Kanal einstellen und den Sprechmodus vorübergehend auf
   `open` setzen, um das Senden des Mikrofons zu prüfen.
5. Zeigt Capture-Health keine rohe oder Software-Übersteuerung, den Codec auf
   `pcm48` umstellen und Wiedergabe sowie Mikrofonsenden prüfen. `pcm16` für
   Fallback-Tests bereithalten, wenn Bandbreite wichtiger ist als volle
   Qualität.
6. PTT active-low gegen Masse verdrahten, das GPIO konfigurieren, den
   Sprechmodus auf `ptt` setzen und Push-to-Talk prüfen.
7. Die dedizierten Tasten A–D active-low gegen Masse verdrahten und in der
   Admin-Oberfläche Aktionen zuweisen.
8. Die Antwort-/Ruf-Taste active-low gegen Masse verdrahten. Gedrückt halten
   bestätigt den neuesten aktiven Ruf und ruft den Absender direkt an; gibt es
   keinen Ruf, antwortet sie dem letzten Direktanrufer.
9. Das ST7789-Display erst aktivieren, wenn die Verdrahtung des Bildschirms
   geprüft ist. Die Vollbild-Zustände zeigen WLAN, Server, Fehler bei
   Anmeldung/Konfiguration und fehlende Konfiguration; der Normalzustand zeigt
   Status, Rufe/Anrufe, Beschriftungen A–D und die Geräte-ID.

### Aufnahmequalität und Pegelstruktur

Der Aufnahmeweg des ESP32 ist bewusst messbar, bevor Codecs mit höherer Rate
dazukommen. Die Firmware meldet einmal pro Sekunde `capture_health` über den
Steuer-WebSocket. Der Server stellt den letzten Bericht im Admin-Zustand als
`session.capture` bereit, zeigt ihn im Client-Editor und warnt bei
Übersteuerung, Stille, hohem DC-Offset oder einem vermutlich falschen
I2S-Kanal.

Empfohlene Standardwerte für das Board-Mikrofon:

- `ES8388 ADC input`: `Differential board mic`
- `ES8388 mic PGA gain`: `9 dB`
- `Capture channel`: `Left`
- `Capture high-pass/DC blocker`: aktiviert
- `ES8388 automatic level control`: wird eingelesen, während der alten
  Inbetriebnahme aber nicht angewendet
- `ES8388 ADC noise gate`: wird eingelesen, während der alten
  Inbetriebnahme aber nicht angewendet
- `Microphone software gain percent`: `100`

In dieser Reihenfolge einstellen:

1. Software-Verstärkung bei `100` lassen.
2. Bei `Differential board mic` den `Capture channel` auf `Left` oder `Right`
   lassen. Für den differenziellen Mikrofonweg nicht `Average` verwenden; das
   kann die gewünschte Stimme auslöschen und Board-/Gleichtaktrauschen
   übrig lassen.
3. Normal sprechen und prüfen, dass roh und in Software übersteuerte Samples
   bei `0` bleiben.
4. Tritt rohe Übersteuerung auf, `ES8388 mic PGA gain` senken.
5. Tritt Übersteuerung nur in Software auf, die Software-Verstärkung senken.
6. Ist die Aufnahme fast still, in Capture-Health `Left` und `Right`
   vergleichen und dann andere ADC-Eingänge probieren.
7. Hochpass/DC-Blocker aktiviert lassen, außer Du misst bewusst den rohen
   DC-Offset.
8. ALC- und Noise-Gate-Einstellungen vorerst nicht anfassen. Sie werden für
   die Anzeige im Admin eingelesen, auf dem alten ES8388-Inbetriebnahme-Weg
   aber nicht angewendet.

Server-DSP nicht nutzen, um eine schlechte Aufnahme zu kaschieren. Hochpass,
Gate, Kompressor und Präsenz-Bearbeitung können brauchbares Audio säubern,
aber analoge Übersteuerung im ES8388-Eingang ist schon beschädigt, bevor der
Server sie empfängt.

### Lokaler Sidetone / Selbst-Mithören

Der ESP32-Client kann optional das eigene Mikrofon lokal abspielen, damit der
Träger sich selbst hört, ohne auf den Server-Mix zu warten. Das ist nur lokales
Mithör-Audio; es ändert weder, was an den Server gesendet wird, noch reguläre
PTT, Routen der dedizierten Tasten oder den Mix auf dem Server.

Den geflashten Rückfallwert in `tools/esp32 menuconfig` einstellen oder später
im Client-Editor des Admins überschreiben, wenn die vom Server verwaltete
ESP32-Audiokonfiguration aktiv ist:

```text
Intercom ESP32 Client
  Local sidetone / self-monitor
```

- `Local sidetone / self-monitor -> Off`: Standard, kein lokales Mithören.
- `Local sidetone / self-monitor -> Firmware mix into playback`: mischt das
  aufgenommene Mikrofon in die lokale Wiedergabe, bevor I2S geschrieben wird.
  Das ist der sicherste erste Testmodus, hat aber etwa einen lokalen
  Audio-Frame Verzögerung.
- `Local sidetone / self-monitor -> ES8388 line-bypass mixer`: wird für ältere
  Konfigurationen eingelesen, ist in der aktuellen alten Inbetriebnahme aber
  bewusst deaktiviert. Firmware-Sidetone verwenden, bis Wiedergabe und
  Aufnahme nachweislich stabil sind.

Nach Änderung dieser Einstellung die Firmware neu bauen und flashen:

```sh
tools/esp32 build
tools/esp32 flash-monitor /dev/cu.usbserial-XXXX
```

`Firmware sidetone gain percent` steuert nur den in der Firmware gemischten
Modus. Die Verstärkungsfelder für den Codec-Bypass bleiben zur Übersicht in der
Config-JSON, aber die Firmware schreibt in dieser Inbetriebnahme keine
Bypass-/Mischer-Register des ES8388. Der Firmware-Weg nimmt den
aufgenommenen PCM-Frame und mischt ihn in denselben Wiedergabe-Frame wie das
Server-Audio. Das ist berechenbar und leicht abzuschalten.

Empfohlene Reihenfolge bei der Inbetriebnahme:

1. Mit `Off` beginnen und normale Server-Wiedergabe sowie Mikrofonsenden
   prüfen.
2. Auf `Firmware mix into playback` umstellen, Verstärkung um `25` lassen, neu
   bauen/flashen und prüfen, dass der Sidetone-Pegel angenehm ist.
3. Codec-Bypass-Sidetone aus lassen, bis der alte Wiedergabe-/Aufnahmeweg
   stabil ist.

### Vom Server verwaltete ESP32-Audiokonfiguration

Die geflashten `menuconfig`-Werte sind der Rückfall für den Betrieb ohne
Server. Sobald der Server in einem `config_update` `esp32_audio.enabled=true`
schickt, überschreibt die Firmware die zur Laufzeit änderbaren
Audio-Standardwerte mit denen vom Server:

- ES8388-ADC-Eingang
- ES8388-Mikrofon-PGA-Verstärkung
- Aufnahmekanal
- Aufnahme-Hochpass/DC-Blocker
- ES8388-ALC und ADC-Noise-Gate, derzeit gemeldet, während der alten
  Inbetriebnahme aber nicht angewendet
- Software-Mikrofonverstärkung
- Software-Lautsprecherverstärkung, angewendet auf den fertigen
  Wiedergabestrom vor dem Schreiben auf I2S; der ES8388-Ausgangstreiber wird
  während der Inbetriebnahme nur als an/stumm verwendet
- Lautstärke der Hinweistöne
- Sidetone-Modus und Firmware-Sidetone-Verstärkung; Codec-Bypass-Sidetone ist
  fest aus
- Tiefe, Unterläufe und Überläufe der Wiedergabe-Warteschlange

Der aktive Codec wird separat über die normale Client-Einstellung `codec` vom
Server verwaltet. Auf dem ESP32 ändert ein Codec-Wechsel nur die
Frame-Größe der UDP-Pakete und die Software-Umrechnung. Die ES8388-Hardware
bleibt fest auf 48 kHz.

Eingestellt wird das im Client-Editor des Admins unter
`ESP32 Audio Hardware`. Ist der Schalter für die Server-Verwaltung aus, kehrt
die Firmware zu ihren geflashten `menuconfig`-Audioeinstellungen zurück. Der
ESP32 meldet in
`capture_health.health.codec_config.server_control_enabled`, ob die vom Server
verwaltete Audiokonfiguration aktiv ist.

Beispiel einer Soll-Konfiguration:

```json
{
  "esp32_audio": {
    "enabled": true,
    "adc_input": "difference",
    "mic_pga_gain_db": 9,
    "capture_channel": "left",
    "mic_software_gain_percent": 100,
    "speaker_software_gain_percent": 100,
    "notification_gain_percent": 50,
    "high_pass_enabled": true,
    "alc_enabled": false,
    "noise_gate_enabled": false,
    "sidetone": {
      "mode": "off",
      "firmware_gain_percent": 25,
      "codec_bypass_gain_percent": 25,
      "mic_bypass_gain_percent": 100
    }
  }
}
```

### Bericht zur Codec-Konfiguration des ESP32

Jede Steuernachricht `capture_health` enthält ein Objekt `codec_config`, damit
die Admin-Oberfläche genau die aktiven Audioeinstellungen auf dem Board
anzeigen kann:

```json
{
  "codec_config": {
    "chip": "es8388",
    "active_codec": "pcm48",
    "server_control_enabled": false,
    "adc_input": "difference",
    "mic_pga_gain_db": 9,
    "capture_channel": "left",
    "mic_software_gain_percent": 100,
    "speaker_software_gain_percent": 100,
    "notification_gain_percent": 50,
    "high_pass_enabled": true,
    "alc_enabled": false,
    "noise_gate_enabled": false,
    "audio_backend": "legacy_i2s_es8388",
    "hardware_sample_rate_hz": 48000,
    "hardware_channels": 2,
    "hardware_bits_per_sample": 16,
    "i2s_sample_rate_hz": 48000,
    "i2s_format": "philips",
    "i2s_slot_width": "16",
    "sidetone": {
      "mode": "off",
      "firmware_gain_percent": 0,
      "codec_bypass_gain_percent": 25,
      "mic_bypass_gain_percent": 100,
      "active_bypass_source": "none",
      "codec_bypass_preserves_dac": true,
      "codec_bypass_available": false
    }
  }
}
```

Mit diesen Feldern prüfst Du, ob die vom Server verwaltete Konfiguration
angewendet wurde, und stellst den Mikrofoneingang sicher ein: Bei roher
Übersteuerung zuerst die analoge PGA senken, die Software-Verstärkung erst
anpassen, wenn der analoge Weg sauber ist.
`notification_gain_percent` wirkt nur auf die lokalen Verbindungstöne des
ESP32. Es beeinflusst weder die Server-Wiedergabe noch die Mikrofonaufnahme
noch den Sidetone. Diese Hinweistöne nutzen einen erzeugten Sinuston aus einer
Lookup-Tabelle mit weichem Ein- und Ausschwingen. Sie brauchen also weder eine
gespeicherte Audiodatei noch teure Trigonometrie pro Sample im
Wiedergabe-Task. Der Wiederverbindungston ist ein kurzer Einzelton, den der
Steuer-Task im getrennten Zustand etwa alle vier Sekunden neu auslöst; zwischen
den Tönen läuft kein langer, stiller Hinweisstrom.
Der fertige Kopfhörerstrom begrenzt die gemischten Samples direkt auf
vorzeichenbehaftetes 16-Bit-PCM und wendet dann den unten beschriebenen
Ruhe-Boden an, wenn der gemischte Wert genau null ist. Eingestellt wird das
unter `Intercom ESP32 Client -> Playback idle tuning`:

- `Keep tiny playback idle floor`
- `Playback idle floor amplitude`

Die Firmware stoppt I2S nicht und nullt den DMA-Puffer nicht rund um die
Wiedergabe von Hinweistönen; der Codec-Ausgang bleibt offen, und Hinweistöne
werden in den normalen Wiedergabestrom gemischt. Der alte I2S-Treiber ist so
konfiguriert, dass das automatische Löschen der TX-Deskriptoren aus ist. So
lässt ein Unterlauf den Treiber keine abrupte DMA-Stille einfügen; der
Wiedergabe-Task schreibt ständig ausdrückliche Ruhe-Frames, wenn kein
Server-Audio und kein Hinweiston anliegt. Standardmäßig nutzen diese
Ruhe-Frames einen konstanten PCM-Boden von `+1`, den leisesten von null
verschiedenen 16-Bit-Wert. Das vermeidet exakte digitale Null nach kurzen
Tönen, ohne breitbandiges Rauschen hinzuzufügen. Kommt das Knacken nach dem
Ton zurück, `Playback idle floor amplitude = 2` oder `3` probieren.
Kommt der Audio-Task nicht hinterher, protokolliert der Monitor gedrosselt
`I2S playback timing warning` mit Schreiblücke, Schreibdauer und Zählern für
verkürzte Schreibvorgänge.
Beim Start wird der DAC des ES8388 digital stummgeschaltet, während die
DAC-Ausgänge und das Ausgangs-Gate des Boards freigegeben werden. Der
Wiedergabe-Task schreibt dann kurz Stille, bis sich alles eingeschwungen hat;
erst danach hebt die Firmware die Stummschaltung auf und spielt den
Verbindungston. Das dynamische Stumm-Gate der Wiedergabe bleibt während der
Inbetriebnahme aus, sodass normale Hinweistöne und Intercom-Audio im ständig
laufenden I2S-Strom bleiben.

#### ESP32: Behebung des Knackens nach Tönen

Das ESP32 Audio Kit erzeugte direkt nach jedem kurzen lokalen Hinweiston ein
Klicken bzw. Knacken, besonders nach dem Wiederverbindungston. Die Ursache war
nicht die Wellenform des Tons selbst. Das haben wir geprüft: mit weicheren
Hüllkurven, ohne Trigonometrie pro Sample im Wiedergabe-Task, mit
abgeschaltetem automatischem Löschen der I2S-TX-Deskriptoren, mit
Zeitmessungs-Logs für I2S-Schreibvorgänge und mit aggressiven Software-
Entklickern. Der I2S-Monitor zeigte, dass die Schreibvorgänge weiter
abgeschlossen wurden und kein Unterlauf auftrat; das Knacken blieb, bis der
Ausgang nicht mehr in exakte digitale Null fiel.

Die funktionierende Lösung:

- I2S und den Ausgangsweg des ES8388 durchgehend laufen lassen.
- I2S für lokale Töne nicht stoppen und neu starten.
- Den DMA-Puffer rund um die Hinweistöne nicht nullen.
- Automatisches Löschen der I2S-TX-Deskriptoren abschalten.
- Den Software-Entklicker entfernen; er hat das Hardwareverhalten nicht
  behoben.
- Exakte Null-Samples durch einen konstanten PCM-Ruhe-Boden von `+1` ersetzen.

Dieses `+1`-Sample ist der leiseste mögliche, von null verschiedene
16-Bit-PCM-Wert. Er verhindert, dass ES8388 bzw. Ausgangsstufe nach kurzen
Tönen in Ruhe fallen oder sich automatisch stummschalten. Anders als der
frühere zufällige ±1-Boden erzeugt er in empfindlichen Kopfhörern kein
hörbares Breitbandrauschen. Deshalb klingt die endgültige Umsetzung sauber:
Der Codec sieht nie einen reinen Null-Ruhestrom, während der Ausgang für den
Hörer praktisch still bleibt.

### Hinweis zum Codec-SDK

ESP-ADF und der Fork `donny681/esp-adf` sind nützliche Referenzen für die
Board-Definitionen des Ai-Thinker Audio Kit und das Verhalten der Codecs,
besonders bei den Board-Varianten mit AC101/ES8388. Diese Firmware nutzt
ESP-IDF direkt. Wir hatten zuvor Espressifs eigenständige Komponente
`esp_codec_dev` ausprobiert, der aktive Inbetriebnahme-Weg ist aber auf die
alte I2S-API plus manuelle ES8388-Registereinrichtung zurückgerollt worden,
passend zum zuletzt bekannt funktionierenden Board-Verhalten. Wir bauen weder
das komplette ADF-Framework noch den ADF-Fork von Ai-Thinker und hängen auch
nicht davon ab.

## English

This is the first ESP-IDF firmware target for `GOU-59`, aimed at the
Ai-Thinker ESP32 Audio Kit V2.2 / ESP32-A1S board with the ES8388 codec.

The ESP32 firmware currently includes:

- Wi-Fi station mode.
- WebSocket control `hello`, startup `config`, `config_update`, `talk`,
  `button`, `ack_alert`, `direct_call`, capture health, and `ping` messages.
- UDP v2 audio packets with `pcm16`, `pcm24`, `pcm48`, or optional mono Opus.
- Mixed audio receive and ES8388 playback through the legacy ESP-IDF I2S driver.
- ES8388 microphone capture through the legacy ESP-IDF I2S driver and transmit to effective
  regular/button routes.
- Regular PTT GPIO, four advertised A-D dedicated buttons, and a separate
  reply/alert hold-to-talk button.
- Optional 1.54 inch 240x240 ST7789 SPI TFT UI rotated 90 degrees for status,
  alerts, button labels, and unit identity.
- Wi-Fi power save disabled after connect.
- PSRAM-preferred playback jitter buffer.
- Local connecting/reconnecting, connected, and disconnected cues with
  configurable notification volume.

The ES8388 hardware path is fixed at `48 kHz`, `16-bit`, stereo, Philips/
standard I2S with MCLK. Network codec selection is software conversion only:
`pcm16` sends/receives 16 kHz packets, `pcm24` sends/receives 24 kHz packets,
and `pcm48` stays native to the hardware path. Opus currently uses the default
24 kHz speech profile on ESP32; keep ESP32 clients on `speech_24_standard`
until firmware profile switching is implemented and validated on hardware.

The firmware currently uses the legacy ESP-IDF I2S API (`driver/i2s.h`) because
that is the last known-good path for this board. It still uses the new I2C
master API (`driver/i2c_master.h`) for ES8388 register control and codec
probing.

### Ai-Thinker ESP32 Audio Kit V2.2 Defaults

The defaults in `main/Kconfig.projbuild` target the common V2.2 ES8388 layout:

| Signal | GPIO |
| --- | ---: |
| I2C SDA | 33 |
| I2C SCL | 32 |
| I2S MCLK | 0 |
| I2S BCLK | 27 |
| I2S LRCK/WS | 25 |
| I2S DOUT | 26 |
| I2S DIN | 35 |
| Speaker amp enable | 21 |

At boot, the firmware probes the I2C bus before ES8388 init and logs every
responding device. A normal ES8388 board should answer at `0x10`. AC101 boards
usually answer at `0x1a`; if that address is present, the firmware logs a hard
warning because this target currently supports ES8388 only. If `0x10` is absent,
the firmware stops before audio init so we do not mistake an AC101 or wrong-pin
board for a broken ES8388 setup. The most reliable physical check is still the
marking on the codec chip/module: Ai-Thinker sold ESP32-A1S/Audio Kit variants
with both AC101 and ES8388 codecs under similar V2.2 naming.

The audio hardware path is deliberately fixed for bring-up:

- ES8388 control is a local manual register sequence matching the old bring-up
  path.
- I2S is Philips/standard format, 48 kHz, 16-bit, stereo, with MCLK enabled.
  This matches the saved old config from the working-era firmware.
- Server codec changes do not reconfigure I2S or rewrite ES8388 format.
- Normal startup uses the same soft reconnecting cue as the disconnected state
  while the client is connecting. There is no separate direct I2S boot tone in
  normal mode.
- `Speaker/headphone output enable polarity`: GPIO21 polarity used when enabling
  the board output gate. If `output-test` writes
  full tone frames and the ES8388 readback looks correct but headphones are
  still silent, try the opposite polarity.
- `Audio TX packet queue length`: encoded mic packets waiting for the network
  task. Capture drops when this queue is full instead of blocking the audio
  core, which protects headset playback from Wi-Fi send stalls.
- `UDP task stack size`: stack for the network send/receive task. Keep this at
  `8192` or higher while using `pcm48` and control telemetry.
- The checked-in `sdkconfig.defaults` selects the large single-app partition and
  enables Opus. The generated local `sdkconfig` stays ignored so lab Wi-Fi,
  server, and pin settings do not get committed.

Current app-size audit on ESP-IDF 5.4, large single-app partition `0x177000`:

| Opus | ST7789 | App size | Free app partition |
|---|---|---:|---:|
| enabled | disabled | `0x11c620` | `0x5a9e0` (24%) |
| enabled | enabled, sample pins | `0x125310` | `0x51cf0` (22%) |
| disabled | enabled, sample pins | `0xf6c30` | `0x803d0` (34%) |
| disabled | disabled | `0xee1a0` | `0x88e60` (37%) |

Runtime heap pressure is reported in `capture_health.memory`, including total
free/minimum heap, internal free heap, largest internal block, PSRAM free heap,
and largest PSRAM block. When the ST7789 UI is enabled, its 240x240 RGB565
framebuffer is `115200` bytes, prefers PSRAM, falls back to general 8-bit heap,
and reports `display.framebuffer_in_psram` plus `display.framebuffer_bytes`.

The ES8388 init path is a local legacy register sequence. Use
`output-test` as the clean local test of ES8388/I2S/PA routing; normal startup
does not play a separate boot test tone.

The firmware does not have a separate semantic "headphone jack" device. It
writes stereo PCM into the ES8388 DAC and enables the codec output pairs that
the board may wire to the headphone/speaker path. In `output-test`, the
firmware now cycles explicit profiles: community Aux/headphone, community
speaker/line1, ADF all-outputs, and GPIO21 forced high/low. The Aux/headphone
profile uses the community-reported ESP32-A1S V2.2 register values:
`DACPOWER=0x0c`, OUT2 volume at `0x21`, and OUT1 muted. The log prints the
active profile before each three-tone sequence, so the first audible profile
tells us which output path your board revision actually uses.

If your board revision has no playback, check the printed PCB revision and try
the alternate DOUT/LRCK pins reported for some A1S V2.2 variants through
`idf.py menuconfig`.

GPIO34-GPIO39 are input-only and do not provide internal pull-ups. If you use
one of those pins for PTT or a dedicated button, wire an external pull-up and
expect the firmware to log a warning instead of enabling the ESP32 internal
pull-up.

### Build And Flash

Use the repo wrapper from the repository root:

```sh
tools/esp32 setup
tools/esp32 doctor
tools/esp32 menuconfig
tools/esp32 build
tools/esp32 flash-monitor /dev/cu.usbserial-XXXX
```

ESP-IDF monitor does not normally exit with `Ctrl+C`. Use `Ctrl+]` to leave
the serial monitor. If your keyboard layout makes that awkward, open the monitor
help with `Ctrl+T` then `Ctrl+H`.

If `idf.py` reports that `build/` is not a CMake build directory, remove the
stale partial build folder and retry:

```sh
tools/esp32 reset-build
tools/esp32 menuconfig
```

In `menuconfig`, set:

- `Intercom ESP32 Client -> Wi-Fi SSID`
- `Intercom ESP32 Client -> Wi-Fi password`
- `Intercom ESP32 Client -> Intercom server host or IP`
- `Intercom ESP32 Client -> Client user ID`, the requested numeric alias
- `Intercom ESP32 Client -> Stable client UID override`, optional fixed lab identity
- `Intercom ESP32 Client -> Audio diagnostic mode`
- `Intercom ESP32 Client -> Initial audio codec`
- `Intercom ESP32 Client -> ES8388 ADC input`
- `Intercom ESP32 Client -> ES8388 mic PGA gain`
- `Intercom ESP32 Client -> Capture channel`
- `Intercom ESP32 Client -> Playback jitter buffer frames`
- `Intercom ESP32 Client -> Playback prefill frames after underrun`
- `Intercom ESP32 Client -> Playback task stack size`
- `Intercom ESP32 Client -> Capture task stack size`
- `Intercom ESP32 Client -> Speaker/headphone output enable polarity`
- `Intercom ESP32 Client -> Swap I2S LRCK/WS and data out pins`, only if all
  output-test route/polarity profiles stay silent
- optional PTT, A-D dedicated button GPIOs, and reply/alert button GPIO
- optional `Intercom ESP32 Client -> ST7789 display`
- optional `Intercom ESP32 Client -> Enable Opus codec support`
- optional `Intercom ESP32 Client -> ESP32 intercom task watchdog`
- optional `Intercom ESP32 Client -> Local sidetone / self-monitor`

Keep the playback/capture task stack sizes at the defaults or higher when
testing `pcm24`, `pcm48`, or Opus. The high-rate codecs use larger 10 ms frames
than `pcm16`; the firmware keeps the large frame buffers off-stack, but the
larger stack guard leaves room for I2S, Opus, and control call frames.

The ST7789 display and battery UI are intentionally hardware-gated:

- Display support is disabled until the screen pins are wired and configured.
- The TFT top row reports battery as unknown. Real battery measurement is
  deferred until the custom PCB defines the ADC divider and charge-state
  signals.
- Hardware pin defaults are placeholders. Confirm ST7789 SPI pins, A-D buttons,
  reply/alert GPIO, and future battery ADC before making a deployable image.

The ESP32 sends both a stable `client_uid` and a requested numeric user ID in
its control `hello`. Leave `Stable client UID override` empty for deployed
boards; the firmware generates a UUID once and stores it in NVS. Set the
override only for repeatable lab images where you deliberately want a fixed
identity. The server enrollment policy decides whether a new UID is
auto-enrolled, held pending for approval, or rejected unless preconfigured.

The playback prefill setting controls how many UDP audio frames are queued
before playback resumes after startup or a buffer underrun. Keep the default
`2` while debugging headphone clicks; it adds a small fixed delay but avoids
hard zero-to-audio edges. The admin client health view reports playback queue
depth, underflows, and overflows from the ESP32 so you can tell whether clicks
are caused by jitter or by source audio artifacts.

### Firmware-Only Audio Diagnostics

Use `Intercom ESP32 Client -> Audio diagnostic mode` before debugging server
routing. These modes intentionally bypass the server so admin config cannot
hide a local ES8388/I2S problem.

- `normal intercom client`: full Wi-Fi, WebSocket, UDP, PTT, capture, playback.
- `output-test`: skips Wi-Fi/control/UDP/capture/PTT and repeatedly plays a
  three-tone local output test through the legacy I2S/ES8388 path using the
  fixed 48 kHz hardware format.
- `capture-test`: skips Wi-Fi/control/UDP/playback/PTT and reads ES8388 capture
  through the legacy I2S path, printing left/right/avg RMS, peak, DC offset, and
  clipping once per second.
- `local-loopback`: skips Wi-Fi/control/UDP/PTT and routes selected mic capture
  directly to headphone playback while printing capture meters.

Recommended bring-up order:

1. Select `output-test`, build, flash, and listen for clean repeated tones. If
   this is silent or only crackles, the fault is below the intercom server:
   physical output path, PA path, jack/speaker path, board variant, or codec
   support.
2. Select `capture-test`, build, flash, and speak normally. Confirm left/right
   meters move clearly above idle noise and do not clip. Use the configured
   capture channel to pick the cleaner side.
3. Select `local-loopback`, build, flash, and confirm the selected mic is
   audible locally without server involvement.
4. Return to `normal intercom client`, start with `pcm16`, then retest `pcm48`
   only after local playback and capture are proven.

The firmware dumps selected ES8388 registers after codec init and after
server-owned ESP32 audio config changes so we can compare the hardware state to
the known-good legacy register map.

The same commands are exposed from this folder through `make`:

```sh
make setup
make menuconfig
make build
make flash-monitor PORT=/dev/cu.usbserial-XXXX
```

The wrapper installs ESP-IDF into `~/.espressif/esp-idf` by default and targets
the `release/v5.4` branch, which keeps us on the ESP-IDF 5.x APIs used by this
first firmware. Override with `ESP_IDF_DIR` or `ESP_IDF_REF` if you already have
a preferred checkout. ESP-IDF downloads the managed `espressif/esp_websocket_client`
and `78/esp-opus` components during the first build.

Start the Rust server on the same LAN:

```sh
cargo run -p server
```

The ESP32 advertises `pcm16`, `pcm24`, `pcm48`, and Opus when Opus is enabled.
Start with `pcm16` while gain-staging a new board. Once the admin capture
meters show normal speech with zero clipping and a healthy peak margin, switch
the client codec to `pcm48` or Opus from the admin UI. `pcm16` is accepted as
the low-bandwidth fallback and now uses linear interpolation plus lightweight
FIR decimation instead of sample hold/averaging, but it will still sound more
constrained than native `pcm48`.

### Bring-Up Order

1. Flash with no PTT GPIO configured and confirm the server shows the client
   online.
2. Configure a listen channel for the ESP32 in the admin UI and verify playback.
3. Open the admin client editor and watch `Live Capture Health` while speaking
   normally at the expected mic distance.
4. Configure a regular TX channel and set talk mode to `open` temporarily to
   verify microphone send.
5. If capture health shows no raw/software clipping, switch the codec to
   `pcm48` and verify both playback and mic send. Keep `pcm16` available for
   fallback testing when bandwidth matters more than full-rate quality.
6. Wire PTT as active-low to ground, configure the GPIO, set talk mode to `ptt`,
   and verify press-to-talk.
7. Wire dedicated A-D buttons as active-low to ground and assign actions in the
   admin UI.
8. Wire the reply/alert button as active-low to ground. Holding it acks the
   newest active alert and direct-calls the alert sender; when no alert exists,
   it replies to the last direct caller.
9. Enable the ST7789 display only after the screen wiring is confirmed. The
   full-screen states cover Wi-Fi, server, enrollment/config errors, and missing
   config; the normal state shows status, alerts/calls, A-D labels, and unit ID.

### Capture Quality And Gain Staging

The ESP32 capture path is intentionally measurable before we add higher-rate
codecs. The firmware reports `capture_health` over the control WebSocket once
per second. The server exposes the latest report in admin state as
`session.capture`, shows it in the client editor, and raises warnings for
clipping, silence, high DC offset, or a likely wrong I2S channel.

Recommended board-mic defaults:

- `ES8388 ADC input`: `Differential board mic`
- `ES8388 mic PGA gain`: `9 dB`
- `Capture channel`: `Left`
- `Capture high-pass/DC blocker`: enabled
- `ES8388 automatic level control`: parsed but not applied during legacy bring-up
- `ES8388 ADC noise gate`: parsed but not applied during legacy bring-up
- `Microphone software gain percent`: `100`

Use this tuning order:

1. Keep software gain at `100`.
2. Keep `Capture channel` on `Left` or `Right` when using `Differential board
   mic`. Do not use `Average` for the differential mic path; it can cancel
   wanted voice and leave board/common noise.
3. Speak normally and confirm raw/software clipped samples stay at `0`.
4. If raw clipping appears, lower `ES8388 mic PGA gain`.
5. If software clipping appears but raw clipping does not, lower software gain.
6. If capture is nearly silent, compare `Left` and `Right` in capture health,
   then try alternate ADC inputs.
7. Leave the high-pass/DC blocker enabled unless you are intentionally measuring
   raw DC offset.
8. Leave ALC/noise-gate settings alone for now. They are parsed for admin
   visibility but not applied during the legacy ES8388 bring-up path.

Do not use server DSP to hide bad capture. High-pass, gate, compressor, and
presence processing can clean usable audio, but analog clipping from the ES8388
input path is already damaged before the server receives it.

### Local Sidetone / Self-Monitor

The ESP32 client can optionally play its own microphone locally so the wearer
can hear themselves without waiting for the server mix. This is local monitor
audio only; it does not change what is transmitted to the server, regular PTT,
dedicated button routes, or the server-side mix.

Configure the flashed fallback in `tools/esp32 menuconfig`, or override it
later from the admin client editor when server-owned ESP32 audio config is
enabled:

```text
Intercom ESP32 Client
  Local sidetone / self-monitor
```

- `Local sidetone / self-monitor -> Off`: default, no local mic monitor.
- `Local sidetone / self-monitor -> Firmware mix into playback`: mixes the
  captured mic into local playback before writing I2S. This is the safest first
  test mode, but it has roughly one local audio frame of delay.
- `Local sidetone / self-monitor -> ES8388 line-bypass mixer`: parsed for older
  configs but intentionally disabled in the current legacy bring-up.
  Use firmware sidetone until playback and capture are proven stable.

After changing this setting, rebuild and flash the firmware:

```sh
tools/esp32 build
tools/esp32 flash-monitor /dev/cu.usbserial-XXXX
```

`Firmware sidetone gain percent` controls only the firmware-mixed mode. The
codec-bypass gain fields are retained in config JSON for visibility, but the
firmware does not write ES8388 bypass/mixer registers in this bring-up pass.
The firmware path uses the captured PCM frame and mixes it into the same
playback frame as server audio, so it is predictable and easy to disable.

Recommended bring-up order:

1. Start with `Off` and verify normal server playback and microphone transmit.
2. Switch to `Firmware mix into playback`, keep gain near `25`, rebuild/flash,
   and verify the sidetone level is comfortable.
3. Leave codec-bypass sidetone off until the legacy playback/capture path is stable.

### Server-Owned ESP32 Audio Configuration

The flashed `menuconfig` values are the standalone fallback. Once the server
sends `esp32_audio.enabled=true` in a `config_update`, the firmware overrides
the runtime-changeable audio defaults from the server:

- ES8388 ADC input
- ES8388 mic PGA gain
- capture channel
- capture high-pass/DC blocker
- ES8388 automatic level control and ADC noise gate, currently reported but not
  applied during legacy bring-up
- microphone software gain
- speaker software gain, applied to the final playback stream before writing
  I2S; the ES8388 output driver is used as enabled/muted during bring-up
- notification sound gain
- sidetone mode and firmware sidetone gain; codec-bypass sidetone is forced off
- playback queue depth, underflows, and overflows

The active codec is server-owned separately through the normal client `codec`
setting. On the ESP32, changing the codec changes only UDP packet frame size and
software conversion. The ES8388 hardware remains fixed at 48 kHz.

Configure this from the admin client editor under `ESP32 Audio Hardware`. If
the server-owned toggle is disabled, the firmware reverts to its flashed
`menuconfig` audio settings. The ESP32 reports whether server-owned audio is
active in `capture_health.health.codec_config.server_control_enabled`.

Example desired config:

```json
{
  "esp32_audio": {
    "enabled": true,
    "adc_input": "difference",
    "mic_pga_gain_db": 9,
    "capture_channel": "left",
    "mic_software_gain_percent": 100,
    "speaker_software_gain_percent": 100,
    "notification_gain_percent": 50,
    "high_pass_enabled": true,
    "alc_enabled": false,
    "noise_gate_enabled": false,
    "sidetone": {
      "mode": "off",
      "firmware_gain_percent": 25,
      "codec_bypass_gain_percent": 25,
      "mic_bypass_gain_percent": 100
    }
  }
}
```

### ESP32 Codec Configuration Report

Every `capture_health` control message includes a `codec_config` object so the
admin UI can show the exact active board-side audio settings:

```json
{
  "codec_config": {
    "chip": "es8388",
    "active_codec": "pcm48",
    "server_control_enabled": false,
    "adc_input": "difference",
    "mic_pga_gain_db": 9,
    "capture_channel": "left",
    "mic_software_gain_percent": 100,
    "speaker_software_gain_percent": 100,
    "notification_gain_percent": 50,
    "high_pass_enabled": true,
    "alc_enabled": false,
    "noise_gate_enabled": false,
    "audio_backend": "legacy_i2s_es8388",
    "hardware_sample_rate_hz": 48000,
    "hardware_channels": 2,
    "hardware_bits_per_sample": 16,
    "i2s_sample_rate_hz": 48000,
    "i2s_format": "philips",
    "i2s_slot_width": "16",
    "sidetone": {
      "mode": "off",
      "firmware_gain_percent": 0,
      "codec_bypass_gain_percent": 25,
      "mic_bypass_gain_percent": 100,
      "active_bypass_source": "none",
      "codec_bypass_preserves_dac": true,
      "codec_bypass_available": false
    }
  }
}
```

Use these fields to confirm that server-owned config was applied and to tune
mic input safely: lower analog PGA first when raw clipping is reported, then
adjust software gain only after the analog path is clean.
`notification_gain_percent` only affects local ESP32 connection sounds. It does
not affect server playback, microphone capture, or sidetone. These notification
tones use a generated lookup-table sine cue with smooth attack/release so they
do not require a stored audio file or expensive per-sample trig in the playback
task. The reconnecting sound is a short one-shot cue that the control task
re-triggers about every four seconds while disconnected; it does not keep a long
silent notification stream active between tones.
The final headphone stream clamps mixed samples directly to signed 16-bit PCM
and then applies the idle floor below when the mixed value is exactly zero.
Tune these under `Intercom ESP32 Client -> Playback idle tuning`:

- `Keep tiny playback idle floor`
- `Playback idle floor amplitude`

The firmware does not stop I2S or zero the DMA buffer around notification
playback; the codec output stays open and notifications are mixed into the
normal playback stream. The legacy I2S driver is configured with TX descriptor
auto-clear disabled so underruns do not ask the driver to inject abrupt DMA
silence; the playback task continuously writes explicit idle frames when there
is no server audio or notification cue. By default those idle frames use a
constant `+1` PCM floor, the quietest non-zero signed 16-bit value, to avoid
exact all-zero digital silence after short tones without adding broadband hiss.
If the post-tone pop returns, try `Playback idle floor amplitude = 2` or `3`.
If the audio task falls behind, the monitor logs throttled
`I2S playback timing warning` messages with write gap, write duration, and short
write counters.
At startup, the ES8388 DAC is digitally muted while the DAC outputs and board
output gate are enabled. The playback task then writes silence for a short
settle window before the firmware unmutes and plays the connecting cue. The
dynamic playback mute gate remains disabled during bring-up, so normal
notifications and intercom audio stay inside the always-running I2S stream.

#### ESP32 Post-Tone Pop Fix

The ESP32 Audio Kit produced a click/pop immediately after each short local
notification tone, especially the reconnecting cue. The root cause was not the
tone waveform itself. We verified this by adding smoother tone envelopes,
removing per-sample trig from the playback task, disabling I2S TX descriptor
auto-clear, adding I2S write timing logs, and trying aggressive software
de-click settings. The I2S monitor showed writes were still completing and
audio was not underrunning; the pop remained until the output stopped entering
exact digital zero.

The working fix is:

- Keep I2S and the ES8388 output path running continuously.
- Do not stop/restart I2S for local tones.
- Do not zero the DMA buffer around notification playback.
- Disable I2S TX descriptor auto-clear.
- Remove the software de-clicker; it did not address the hardware behavior.
- Replace exact zero output samples with a constant `+1` PCM idle floor.

That `+1` sample is the quietest possible non-zero signed 16-bit PCM value. It
keeps the ES8388/output stage from settling or auto-muting after short tones,
but unlike the earlier random ±1 floor, it does not add audible broadband hiss
in sensitive headphones. This is why the final implementation sounds clean:
the codec never sees an all-zero idle stream, while the output remains
effectively silent to the listener.

### Codec SDK Note

ESP-ADF and the `donny681/esp-adf` fork are useful references for Ai-Thinker
Audio Kit board definitions and codec behavior, especially AC101/ES8388 board
variants. This firmware uses ESP-IDF directly. We previously tried
Espressif's standalone `esp_codec_dev` component, but the active bring-up path
has been rolled back to legacy I2S plus manual ES8388 register setup to match
the last known working board behavior. We do not build or depend on the full
ADF framework or the Ai-Thinker ADF fork.
