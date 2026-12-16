# Stream-Deck+-Bridge / Stream Deck+ Bridge

[Deutsch](#deutsch) | [English](#english)

## Deutsch

`deck` macht aus einem Elgato **Stream Deck+** am Raspberry Pi eine
GreenLine-Sprechstelle. Das Programm läuft neben dem Pi-Client und steuert
ihn über dessen lokale API (`http://127.0.0.1:41001`). Die Bedienung
entspricht den Kacheln der App, siehe [Bedienung](../../docs/operation.md#deutsch).

### Belegung

| ON AIR aus | ON AIR an |
| --- | --- |
| ![Stream Deck+ mit ON AIR aus, Regler 1 stellt die untere Reihe](../../docs/assets/stream-deck-on-air-off.jpg) | ![Stream Deck+ mit ON AIR auf Sendung](../../docs/assets/stream-deck-on-air.jpg) |

| Element | Funktion |
| --- | --- |
| 8 Tasten | Talk-Tasten in der Kachel-Reihenfolge aus dem Admin. **Halten** = sprechen, **doppeltippen** = rastend, rastende Taste antippen = schließen. |
| Tastenfarben | Dunkles Blaugrau = bereit, **rot** = spricht („SPRICHT“/„GERASTET“), **gelb** = Ruf auf dem eigenen Kanal, die Taste des Rufers leuchtet; **gelb blinkend** = der Rufer spricht. Halten = antworten. |
| ON AIR | Nur mit *ON-AIR-Leitung* im Admin: immer unten rechts, auch nach dem Blättern. Einmal drücken = auf Sendung (**rot mit weißem Rahmen**), noch einmal = aus. Roter Rahmen mit „unterbrochen“ = Du sprichst gerade intern. Es bleiben 7 Tasten für Kanäle. |
| Mehr Kanäle als Tasten | Die letzte Taste wird zu „mehr“ und blättert weiter, mit ON AIR die vorletzte. |
| 4 Drehregler | Hörlautstärke der Taste darüber in der **oberen** Reihe, 1 dB pro Raste (schnell gedreht 3 dB), von −40 bis +6 dB; gelbe Marke = 0 dB. Bei −40 dB hält der Regler an, erst eine Raste weiter steht „AUS“. **Drücken** = dieser Regler stellt die Taste in der **unteren** Reihe. Noch einmal drücken oder 10 Sekunden nichts tun = zurück. Gehört die Taste einer Sprechstelle, stellt der Regler auch, wie laut ihre Rufe an Dich sind. |
| Touch-Leiste | Kanalname, Zustand und Pegel pro Regler; blau = wird gehört, grüner Pegel = nur Rufe an Dich, gelber Rahmen = dort spricht jemand, violetter Rahmen = untere Reihe. **Antippen** = Mithören an/aus; eine Programmleitung (IFB) lässt sich so nur einschalten, nicht aus. **Wischen** = Kanäle ohne Taste (nur Hören, eigener Kanal), nach 10 Sekunden zurück. Ein gelbes Band unten meldet Rufe, die keiner Taste zugeordnet werden können. |

Der eigene Kanal wird immer gehört und lässt sich nicht abschalten.

### Installation auf dem Pi (Raspberry Pi OS 64 Bit)

1. Auf GitHub unter *Actions* → *Pi build* den letzten erfolgreichen Lauf
   öffnen und das Artefakt `greenline-pi-aarch64` herunterladen. Es entsteht
   bei jedem Push auf `main`, der Clients betrifft, oder per *Run workflow*.
2. Auf den Pi kopieren und entpacken:
   ```sh
   unzip greenline-pi-aarch64.zip
   tar xzf greenline-pi-aarch64.tar.gz
   cd greenline-pi
   sudo ./install.sh
   ```
3. Headset in `/etc/greenline/greenline.env` eintragen. Die Server-Adresse
   (`GREENLINE_SERVER`) darf leer bleiben, siehe unten.
4. Dienste starten:
   ```sh
   sudo systemctl restart greenline-pi greenline-deck
   ```
5. Im Admin die neue Sprechstelle einrichten (Sprechen/Hören, eigener Kanal,
   Kachel-Reihenfolge).

`install.sh` legt die Programme nach `/opt/greenline`, installiert die
udev-Regel (Zugriff aufs Stream Deck ohne Root) und zwei systemd-Dienste,
die beim Booten starten. Logs: `journalctl -u greenline-deck -f`.

**Bluetooth-Headset (nur zum Ausprobieren):** Der Dienst findet ein
Bluetooth-Headset nicht unter seinem Namen, sondern nur über PipeWire. Trage in
`greenline.env` ein (1000 ist die Nummer aus `id -u`):

```
GREENLINE_INPUT=pipewire
GREENLINE_OUTPUT=pipewire
XDG_RUNTIME_DIR=/run/user/1000
```

Benutzt wird das Gerät, das PipeWire als Standard führt (`wpctl status`).
PipeWire läuft nur, solange der Benutzer angemeldet ist. Für die Produktion
gehört ein USB-Headset an den Pi. Findet der Dienst kein passendes Headset,
startet er alle paar Sekunden neu; im Protokoll steht dann `no input device
matched`.

**Server finden:** Ist `GREENLINE_SERVER` leer, sucht der Pi den Server per
mDNS. Das klappt nur im selben Netz, nicht über VLANs oder Router hinweg. Er
merkt sich den Server und wartet nach dem Einschalten bis zu einer Minute auf
ihn, bevor er einen anderen nimmt. Findet er mehrere unbekannte, verbindet er
sich nicht und meldet das im Protokoll (`journalctl -u greenline-pi -f`). Für
feste Plätze in der Produktion ist eine eingetragene Adresse sicherer. Den
gemerkten Server vergisst er, wenn Du `~/.config/intercom-suite/last-server`
löschst.

**Vorbereitete Sprechstelle:** Trage die Nummer aus dem Admin bei
`GREENLINE_STATION` ein, zum Beispiel `GREENLINE_STATION=5`. Der Pi übernimmt
beim ersten Anmelden alle Einstellungen dieser Sprechstelle. War er schon einmal
angemeldet, ordnest Du ihn stattdessen im Admin zu: *Sprechstellen* →
*Geräte-Anmeldung*. Bei einer älteren Installation fehlt die Zeile in
`greenline.env`, dann ergänze sie.

### Selbst bauen

```sh
cargo build --release -p deck   # auf Linux: libudev-dev nötig
```

## English

`deck` turns an Elgato **Stream Deck+** on a Raspberry Pi into a GreenLine
station. It runs next to the Pi client and drives it through the client's
local API (`http://127.0.0.1:41001`). Operation matches the app's tiles, see
[Operation](../../docs/operation.md#english).

### Layout

| ON AIR off | ON AIR on |
| --- | --- |
| ![Stream Deck+ with ON AIR off, dial 1 sets the lower row](../../docs/assets/stream-deck-on-air-off.jpg) | ![Stream Deck+ with ON AIR lit](../../docs/assets/stream-deck-on-air.jpg) |

| Element | Function |
| --- | --- |
| 8 keys | Talk keys in the admin tile order. **Hold** to talk, **double-tap** to latch, tap a latched key to close it. |
| Key colors | Dark blue-gray = ready, **red** = talking ("SPRICHT"/"GERASTET"), **yellow** = a call on the own channel lights the caller's key; **blinking yellow** = the caller is speaking. Hold to reply. |
| ON AIR | Only with an *ON-AIR-Leitung* (on-air line) in the admin: always at the lower right, on every page. Press once = on air (**red with a white frame**), press again = off. A red frame with "unterbrochen" (interrupted) = you are talking internally. 7 keys remain for channels. |
| More channels than keys | The last key becomes "mehr" (more) and pages on; with ON AIR the one before it. |
| 4 encoders | Listen level of the key above in the **upper** row, 1 dB per click (3 dB when turned fast), from −40 to +6 dB; yellow tick = 0 dB. The encoder stops at −40 dB, one more click is “AUS” (off). **Press** = this encoder sets the key in the **lower** row. Press again or leave it alone for 10 seconds = back. If a station owns the key, the encoder also sets how loud its calls to you are. |
| Touch strip | Channel name, state and level per encoder; blue = listening, green level = only its calls to you, yellow frame = someone is talking there, violet frame = lower row. **Tap** = listen on/off; a program line (IFB) can only be switched on this way, not off. **Swipe** = channels without a key (listen only, own channel), back after 10 seconds. A yellow band at the bottom reports calls no key can show. |

The own channel is always listened and cannot be switched off.

### Installing on the Pi (Raspberry Pi OS 64-bit)

1. On GitHub, open *Actions* → *Pi build*, pick the latest successful run and
   download the `greenline-pi-aarch64` artifact. It is built on every push
   to `main` that touches the clients, or via *Run workflow*.
2. Copy it to the Pi and unpack:
   ```sh
   unzip greenline-pi-aarch64.zip
   tar xzf greenline-pi-aarch64.tar.gz
   cd greenline-pi
   sudo ./install.sh
   ```
3. Set the headset in `/etc/greenline/greenline.env`. The server address
   (`GREENLINE_SERVER`) may stay empty, see below.
4. Start the services:
   ```sh
   sudo systemctl restart greenline-pi greenline-deck
   ```
5. Set up the new station in the admin (talk/listen, own channel, tile
   order).

`install.sh` puts the programs in `/opt/greenline`, installs the udev rule
(Stream Deck access without root) and two systemd services that start at
boot. Logs: `journalctl -u greenline-deck -f`.

**Bluetooth headset (for trying things out only):** the service cannot find a
Bluetooth headset by its name, only through PipeWire. Put this in
`greenline.env` (1000 is the number shown by `id -u`):

```
GREENLINE_INPUT=pipewire
GREENLINE_OUTPUT=pipewire
XDG_RUNTIME_DIR=/run/user/1000
```

It uses PipeWire's default device (`wpctl status`). PipeWire only runs while the
user is logged in. For productions, use a USB headset. If the service finds no
matching headset, it restarts every few seconds and the log says `no input
device matched`.

**Finding the server:** with an empty `GREENLINE_SERVER` the Pi searches for the
server by mDNS. This works within one network only, not across VLANs or routers.
The Pi remembers its server and waits up to a minute for it after power-up
before using another one. If it finds several unknown servers, it does not
connect and says so in the log (`journalctl -u greenline-pi -f`). For fixed
positions in a production, a configured address is safer. Delete
`~/.config/intercom-suite/last-server` to make it forget the server.

**Prepared station:** set `GREENLINE_STATION` to the number from the admin, for
example `GREENLINE_STATION=5`. On its first registration the Pi takes over all
settings of that station. If it has registered before, assign it in the admin
instead: *Sprechstellen* → *Geräte-Anmeldung*. Older installations lack this line
in `greenline.env`; add it there.

### Building yourself

```sh
cargo build --release -p deck   # on Linux: needs libudev-dev
```
