# Stream-Deck+-Bridge / Stream Deck+ Bridge

[Deutsch](#deutsch) | [English](#english)

## Deutsch

`deck` macht aus einem Elgato **Stream Deck+** am Raspberry Pi eine
GreenLine-Sprechstelle. Das Programm läuft neben dem Pi-Client und steuert
ihn über dessen lokale API (`http://127.0.0.1:41001`). Die Bedienung
entspricht den Kacheln der App, siehe [Bedienung](../../docs/operation.md#deutsch).

### Belegung

| Element | Funktion |
| --- | --- |
| 8 Tasten | Talk-Tasten in der Kachel-Reihenfolge aus dem Admin. **Halten** = sprechen, **doppeltippen** = rastend, rastende Taste antippen = schließen. |
| Tastenfarben | Grau = bereit, **rot** = spricht („SPRICHT“/„GERASTET“), **gelb** = Ruf auf dem eigenen Kanal, die Taste des Rufers leuchtet; **gelb blinkend** = der Rufer spricht. Halten = antworten. |
| Mehr als 8 Kanäle | Die letzte Taste wird zu „more“ und blättert weiter. |
| 4 Drehregler | Hörlautstärke des Kanals darüber (0–200 %, gelbe Marke = 100 %). **Drücken** = Listen an/aus. |
| Touch-Leiste | Kanalname, Zustand und Pegel pro Regler; blau = wird gehört, gelber Rahmen = dort spricht jemand. **Wischen** = nächste vier Kanäle, **Antippen** = Listen an/aus. Ein gelbes Band unten meldet Rufe, die keiner Taste zugeordnet werden können. |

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
3. Server-Adresse und Headset in `/etc/greenline/greenline.env` eintragen.
4. Dienste starten:
   ```sh
   sudo systemctl restart greenline-pi greenline-deck
   ```
5. Im Admin die neue Sprechstelle einrichten (Sprechen/Hören, eigener Kanal,
   Kachel-Reihenfolge).

`install.sh` legt die Programme nach `/opt/greenline`, installiert die
udev-Regel (Zugriff aufs Stream Deck ohne Root) und zwei systemd-Dienste,
die beim Booten starten. Logs: `journalctl -u greenline-deck -f`.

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

| Element | Function |
| --- | --- |
| 8 keys | Talk keys in the admin tile order. **Hold** to talk, **double-tap** to latch, tap a latched key to close it. |
| Key colors | Gray = ready, **red** = talking ("SPRICHT"/"GERASTET"), **yellow** = a call on the own channel lights the caller's key; **blinking yellow** = the caller is speaking. Hold to reply. |
| More than 8 channels | The last key becomes "mehr" (more) and pages on. |
| 4 encoders | Listen level of the channel above (0–200 %, yellow tick = 100 %). **Press** = listen on/off. |
| Touch strip | Channel name, state and level per encoder; blue = listening, yellow frame = someone is talking there. **Swipe** = next four channels, **tap** = listen on/off. A yellow band at the bottom reports calls no key can show. |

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
3. Set the server address and headset in `/etc/greenline/greenline.env`.
4. Start the services:
   ```sh
   sudo systemctl restart greenline-pi greenline-deck
   ```
5. Set up the new station in the admin (talk/listen, own channel, tile
   order).

`install.sh` puts the programs in `/opt/greenline`, installs the udev rule
(Stream Deck access without root) and two systemd services that start at
boot. Logs: `journalctl -u greenline-deck -f`.

### Building yourself

```sh
cargo build --release -p deck   # on Linux: needs libudev-dev
```
