# Bedienung / Operation

[Deutsch](#deutsch) | [English](#english)

## Deutsch

Diese Anleitung beschreibt, wie GreenLine eingerichtet und bedient wird:
im Admin für den Aufbau, an den Sprechstellen (Web, Desktop, iPhone/Android,
Pi) für den Betrieb.

### Grundprinzip

| Begriff | Bedeutung | Riedel-Vergleich |
| --- | --- | --- |
| **Kanal** | Eine Partyline/Konferenz, z. B. „Regie“, „Ton“, „Kamera Produktion“. | Konferenz |
| **Client** | Eine Sprechstelle: Desktop, App, Pi, ESP32-Beltpack, Bridge. | Panel |
| **Talk / Listen** | Pro Client und Kanal: darf sprechen / hört mit. | Talk-/Listen-Taste einer Konferenz |
| **Eigener Kanal** | Der Kanal, über den eine Sprechstelle erreicht wird („Panel-Adresse“). Wird immer gehört. | Rufziel einer Sprechstelle |
| **Button** | Zusätzliche Taste pro Client: mehrere Kanäle und/oder Direktruf an Teilnehmer, tastend/rastend/exklusiv. | Punkt-zu-Punkt-, Gruppen-, IFB-Taste |

Der Server mischt und routet alles. Jede Sprechstelle hört sich selbst nicht
(Mix-Minus).

### Einrichtung im Admin

Admin öffnen: `http://<server>:40002/admin/`

1. **Kanäle anlegen:** Seite *Routing* → *Channels*: Channel-ID und Name
   eintragen → *Save Channel*.
2. **Client einrichten:** Seite *Clients* → Client wählen oder *Add Client*.
   - *Display Name*: Name der Sprechstelle, z. B. „BiMi“.
   - *Own Channel*: eigener Kanal der Sprechstelle. Listen wird dafür
     automatisch gesetzt und lässt sich am Client nicht abwählen.
   - *Talk Mode*: **PTT** für den Normalbetrieb. *Open* bedeutet offenes
     Mikrofon auf **alle** Talk-Kanäle.
   - Routing-Tabelle: pro Kanal *Listen* (hört) und *Regular TX* (Talk-Kachel
     vorhanden) anhaken.
   - *Tile Order on the Client*: Reihenfolge der Kacheln per Drag & Drop
     oder ↑/↓. Gilt für Talk- und Listen-Kacheln gleich; die Kanal-IDs
     ändern sich nicht. *Reset to ID order* stellt die Sortierung nach ID
     wieder her.
   - *Add Button*: Sondertasten, *Mode* = momentary (tastend), latching
     (rastend), *exclusive* = während die Taste aktiv ist, schweigen alle
     anderen Sprechwege dieser Sprechstelle.
   - *Save Client*.
3. **Geräte-ID ändern:** im Client-Editor die *User ID* ändern und
   speichern. Das verbundene Gerät übernimmt die neue ID.
4. **Client löschen:** *Delete Desired Config*. Ist der Client offline,
   verschwindet er aus der Liste; verbundene Clients bleiben sichtbar,
   solange sie online sind.

**Sauber neu anfangen:** Server stoppen, `intercom-state.json` im
Repo-Ordner umbenennen (z. B. in `intercom-state.backup.json`), Server
starten. Er beginnt mit den Standardkanälen; die Clients melden sich neu an.

### Bedienung an der Sprechstelle

Die Oberfläche hat zwei Kachelfelder.

**Talk to** – eine Kachel pro Kanal, auf dem gesprochen werden darf:

| Geste | Wirkung |
| --- | --- |
| Halten | Sprechen auf diesem Kanal, solange gedrückt (Kachel rot) |
| Doppeltippen | Rastend: bleibt offen (Kachel rot, „latched“) |
| Antippen einer rastenden Kachel | Wieder schließen |

Mehrere Kacheln können gleichzeitig offen sein. Bei *Mute* sind alle
Talk-Kacheln gesperrt. Steht der Client auf *Open*, erscheint unten der
grüne Balken „Open mic · LIVE“; Antippen schaltet zurück auf PTT.

**Listen** – eine Kachel pro Kanal:

| Darstellung | Bedeutung |
| --- | --- |
| Helle Schrift, blaue LEDs | Kanal wird gehört; Antippen schaltet ab bzw. an |
| Graue Schrift, „off“ | Kanal wird nicht gehört |
| Weißer Rahmen, „own channel“ | Eigener Kanal: immer gehört, steht vorn |
| Gelber Rahmen | Jemand hat auf diesem Kanal die Taste gedrückt |
| Gelb blinkend | … und spricht gerade |
| Gelbe Fläche | Ruf auf einem Kanal, den Du gerade **nicht** hörst: antippen zum Mithören |

Die Unterzeile zeigt, wer spricht („▶ BiMi“), sonst wie viele Teilnehmer
den Kanal hören („2 present“). *Assigned/All* blendet alle Kanäle ein.

**Lautstärke:** Neben jeder Taste sitzt ein Drehregler, von −40 bis +6 dB.
Ganz unten ist „off“. Bei 0 dB zeigt er nach oben. Das Kopfhörer-Symbol heißt:
Er stellt immer ein, wie laut **Du hörst**, nie wie laut Du sendest. Deine
Sendelautstärke ist *Mic Gain* und gilt für alle Ziele.

| Bedienung | Wirkung |
| --- | --- |
| Ziehen nach oben / unten | lauter / leiser |
| Mausrad über dem Regler | lauter / leiser |
| Doppelklick | zurück auf 0 dB |
| Pfeiltasten, wenn der Regler gewählt ist | ±1 dB |

- Neben einer **Listen**-Taste regelt er den Kanal.
- Neben einer **Talk**-Taste regelt er, wie laut Du **diese Station** hörst,
  egal auf welchem Kanal sie ankommt. Gehört der Kanal keiner Station
  (Konferenzkanal), regelt er den Kanal, gleich wie der Listen-Regler.

Die LED-Reihe in den Listen-Tasten zeigt den eingestellten Wert, keinen Audiopegel. Der Server
speichert die Werte pro Sprechstelle. Der Admin kann die Regler über die Option
*Volumes* beim Client sperren.

**Gerufen werden und antworten:** Ruft jemand auf Deinem eigenen Kanal,
leuchtet – wie beim Riedel – **die Talk-Kachel des Rufers** gelb, mit
„▶ Name“ darunter (blinkend, solange er spricht). **Diese Kachel halten** =
antworten: Du sprichst auf seinem eigenen Kanal, den er immer hört.

Hat der Rufer keinen eigenen Kanal oder hast Du dafür keine Talk-Kachel,
leuchtet stattdessen Deine eigene Listen-Kachel („▶ Name · hold to reply“).
**Halten** spricht dann per Direktruf zurück (Auto-Reverse), auch ohne
Talk-Recht. Rufen mehrere, geht die Antwort an alle.

### Live Talk Matrix (Admin)

Auf dem *Dashboard* und der Seite *Routing* zeigt die Matrix, wer gerade
wohin spricht – die Übersicht für EIC bzw. Kommando.

- Zeilen = Sprechstellen (● online, ○ offline), Spalten = Kanäle, rechts
  *Direct* für Direktrufe.
- `T` = darf sprechen, `L` = hört.
- **▶** hellrot = Taste gedrückt, kräftig rot = Taste gedrückt und Stimme
  aktiv. Der Spaltenkopf wird rot, sobald jemand auf dem Kanal spricht.
- Grüner Rahmen = eigener Kanal der Sprechstelle.
- Darunter die Liste „**A → Kanal** heard by …“; hört niemand zu, steht dort
  **„nobody listening“**.

### Steuerung per API (Pi, Stream Deck, Skripte)

Desktop- und Pi-Client bieten lokal dieselben Aktionen wie die Oberfläche:

| Aufruf (POST) | Wirkung |
| --- | --- |
| `/channels/<id>/down`, `/channels/<id>/up` | Talk-Kachel halten / loslassen |
| `/channels/<id>/toggle` | Talk-Kachel rastend an/aus |
| `/calls/<user>/down`, `/calls/<user>/up` | Direktruf an Teilnehmer halten / loslassen |
| `/reply/down`, `/reply/up` | Dem letzten Direktrufer antworten |

## English

This guide covers setting up GreenLine in the admin UI and operating it at
the stations (web, desktop, iPhone/Android, Pi).

### Concepts

| Term | Meaning | Riedel equivalent |
| --- | --- | --- |
| **Channel** | A party line/conference, e.g. "Director", "Audio", "Cameras". | Conference |
| **Client** | A station: desktop, app, Pi, ESP32 beltpack, bridge. | Panel |
| **Talk / Listen** | Per client and channel: may talk / listens. | Conference talk/listen key |
| **Own channel** | The channel a station is reached on (its "panel address"). Always listened. | A station's call target |
| **Button** | Extra key per client: several channels and/or direct call to users; momentary, latching or exclusive. | Point-to-point, group, IFB key |

The server mixes and routes everything. No station hears itself (mix-minus).

### Setup in the admin UI

Open the admin at `http://<server>:40002/admin/`.

1. **Create channels:** *Routing* → *Channels*: enter channel ID and name →
   *Save Channel*.
2. **Set up a client:** *Clients* → pick a client or *Add Client*.
   - *Display Name*: station name.
   - *Own Channel*: the station's own channel. Listen is set automatically
     and cannot be deselected on the client.
   - *Talk Mode*: **PTT** for normal operation. *Open* means an open mic to
     **all** talk channels.
   - Routing table: tick *Listen* and *Regular TX* (gives a talk tile) per
     channel.
   - *Tile Order on the Client*: drag & drop or ↑/↓. Applies to talk and
     listen tiles alike; channel IDs stay unchanged. *Reset to ID order*
     restores ID sorting.
   - *Add Button*: extra keys; *Mode* momentary or latching; *exclusive*
     silences every other talk path of the station while active.
   - *Save Client*.
3. **Change a device's ID:** edit *User ID* in the client editor and save;
   the connected device takes over the new ID.
4. **Delete a client:** *Delete Desired Config*. Offline clients leave the
   list; connected clients stay visible while online.

**Clean start:** stop the server, rename `intercom-state.json` in the repo
folder (e.g. to `intercom-state.backup.json`), start the server. It starts
with the default channels; clients enroll again.

### Operating a station

The UI has two tile areas.

**Talk to** – one tile per channel the station may talk on:

| Gesture | Effect |
| --- | --- |
| Hold | Talk on this channel while pressed (tile red) |
| Double-tap | Latch: stays open (tile red, "latched") |
| Tap a latched tile | Close it |

Several tiles can be open at once. *Mute* locks all talk tiles. In *Open*
talk mode a green "Open mic · LIVE" bar appears; tapping it returns to PTT.

**Listen** – one tile per channel:

| Look | Meaning |
| --- | --- |
| Bright text, blue LEDs | Listening; tap to toggle |
| Gray text, "off" | Not listening |
| White frame, "own channel" | Own channel: always listened, shown first |
| Yellow ring | Someone keyed this channel |
| Blinking yellow | … and is speaking |
| Yellow fill | A call on a channel you are **not** listening to: tap to listen |

The subline shows who is talking ("▶ BiMi"), otherwise how many members
listen ("2 present"). *Assigned/All* shows every channel.

**Volume:** every key has a knob next to it, from −40 to +6 dB, with "off" at
the bottom. At 0 dB it points straight up. Drag it up or down, scroll over it,
double-click for 0 dB, or use the arrow keys (±1 dB). The headphones symbol
means it always sets how loud **you hear**, never how loud you send. Your send
level is *Mic Gain* and applies to every destination.

- Next to a **Listen** key it sets the channel level.
- Next to a **Talk** key it sets how loud you hear **that station**, whichever
  channel it arrives on. If no station owns the channel (party line), it sets
  the channel level, same as the listen knob.

The LED row on listen keys shows the setting, not an audio level. The server stores the
values per station. The admin can lock the knobs by turning off volumes.

**Being called and replying:** when someone calls on your own channel,
**the caller's talk tile** lights yellow, Riedel-style, with "▶ Name"
underneath (blinking while they speak). **Hold that tile** to reply: you
talk on their own channel, which they always hear.

If the caller has no own channel, or you have no talk tile for it, your own
listen tile lights instead ("▶ Name · hold to reply"). **Holding** it talks
back as a direct call (auto-reverse), even without talk rights. With several
callers the reply goes to all of them.

### Live talk matrix (admin)

On the *Dashboard* and the *Routing* page the matrix shows who is talking
where – the overview for the EIC or command position.

- Rows = stations (● online, ○ offline), columns = channels, *Direct* on
  the right for direct calls.
- `T` = may talk, `L` = listens.
- **▶** light red = key pressed, strong red = key pressed with voice. A
  column header turns red while anyone talks on that channel.
- Green frame = the station's own channel.
- Below: "**A → channel** heard by …"; if nobody listens it shows
  **"nobody listening"**.

### Control via API (Pi, Stream Deck, scripts)

Desktop and Pi clients expose the same actions locally:

| Request (POST) | Effect |
| --- | --- |
| `/channels/<id>/down`, `/channels/<id>/up` | Hold / release a talk tile |
| `/channels/<id>/toggle` | Latch / unlatch a talk tile |
| `/calls/<user>/down`, `/calls/<user>/up` | Hold / release a direct call |
| `/reply/down`, `/reply/up` | Reply to the last direct caller |
