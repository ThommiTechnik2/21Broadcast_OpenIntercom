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
| **Sprechstelle** | Ein Gerät im Netz (technisch „Client“): Desktop, App, Pi, ESP32-Beltpack, Bridge. | Panel |
| **Sprechen / Hören** | Pro Sprechstelle und Kanal: darf sprechen / hört mit. | Talk-/Listen-Taste einer Konferenz |
| **Eigener Kanal** | Der Kanal, über den eine Sprechstelle erreicht wird („Panel-Adresse“). Wird immer gehört. | Rufziel einer Sprechstelle |
| **Taste** | Zusätzliche Taste pro Sprechstelle: mehrere Kanäle und/oder Direktruf an Teilnehmer, tastend/rastend/exklusiv. | Punkt-zu-Punkt-, Gruppen-, IFB-Taste |

Der Server mischt und routet alles. Jede Sprechstelle hört sich selbst nicht
(Mix-Minus).

### Einrichtung im Admin

Admin öffnen: `http://<server>:40002/admin/`

1. **Kanäle anlegen:** Seite *Routing* → *Kanäle*: Kanal-ID und Name
   eintragen → *Kanal speichern*.
2. **Sprechstelle einrichten:** Seite *Sprechstellen* → Sprechstelle wählen oder
   *Sprechstelle hinzufügen*.
   - *Anzeigename*: Name der Sprechstelle, z. B. „BiMi“.
   - *Eigener Kanal*: Er wird immer gehört. *Hören* ist dafür automatisch
     gesetzt und lässt sich an der Sprechstelle nicht abwählen.
   - *Sprechmodus*: **PTT** für den Normalbetrieb. *Offen* bedeutet offenes
     Mikrofon auf **alle** Sprechkanäle.
   - Routing-Tabelle: pro Kanal *Hören* und *Sprechen* anhaken. Nur mit
     *Sprechen* gibt es für den Kanal eine Sprechen-Kachel.
   - *Reihenfolge der Tasten an der Sprechstelle*: Reihenfolge der Kacheln per Drag & Drop
     oder ↑/↓. Gilt für Sprechen- und Hören-Kacheln gleich; die Kanal-IDs
     ändern sich nicht. *Nach Kanal-ID sortieren* stellt die
     Sortierung nach ID wieder her.
   - *Taste hinzufügen*: Sondertasten, *Verhalten* = *Tastend* oder
     *Rastend*. *Exklusiv* = während die Taste aktiv ist, schweigen alle
     anderen Sprechwege dieser Sprechstelle.
   - *Sprechstelle speichern*.
3. **Geräte-ID ändern:** beim Bearbeiten der Sprechstelle die *ID* ändern und
   speichern. Das verbundene Gerät übernimmt die neue ID.
4. **Offline vorbereiten und Gerät zuweisen:** Sprechstellen lassen sich fertig
   einrichten, bevor es ein Gerät dafür gibt. Meldet sich später ein Gerät an,
   steht es auf der Seite *Sprechstellen* unter *Geräte-Anmeldung*. Wähle dort in
   der Spalte *Sprechstelle* die vorbereitete aus, das Gerät übernimmt alle
   Einstellungen. So tauschst Du auch ein defektes Gerät. Apps und Pis mit
   älterer Version danach einmal neu starten.
5. **Sprechstelle löschen:** *Einstellungen löschen*. Ist die Sprechstelle
   offline, verschwindet sie aus der Liste; verbundene bleiben sichtbar,
   solange sie online sind.

**Sauber neu anfangen:** Server stoppen, `intercom-state.json` im
Repo-Ordner umbenennen (z. B. in `intercom-state.backup.json`), Server
starten. Er beginnt mit den Standardkanälen; die Sprechstellen melden sich neu an.

### Bedienung an der Sprechstelle

Die Oberfläche hat zwei Kachelfelder.

**Sprechen** – eine Kachel pro Kanal, auf dem gesprochen werden darf:

| Geste | Wirkung |
| --- | --- |
| Halten | Sprechen auf diesem Kanal, solange gedrückt (Kachel rot) |
| Doppeltippen | Rastend: bleibt offen (Kachel rot, „gerastet“) |
| Antippen einer rastenden Kachel | Wieder schließen |

Mehrere Kacheln können gleichzeitig offen sein. Bei *Stumm* sind alle
Sprechen-Kacheln gesperrt. Steht die Sprechstelle auf *Offen*, erscheint unten
der grüne Balken „Mikrofon offen · LIVE“; Antippen schaltet zurück auf PTT.

**Hören** – eine Kachel pro Kanal:

| Darstellung | Bedeutung |
| --- | --- |
| Helle Schrift, blaue LEDs | Kanal wird gehört; Antippen schaltet ab bzw. an |
| Graue Schrift, „aus“ | Kanal wird nicht gehört |
| Weißer Rahmen, „eigener Kanal“ | Eigener Kanal: immer gehört, steht vorn |
| Gelber Rahmen | Jemand hat auf diesem Kanal die Taste gedrückt |
| Gelb blinkend | … und spricht gerade |
| Gelbe Fläche | Ruf auf einem Kanal, den Du gerade **nicht** hörst: antippen zum Mithören |

Spricht jemand, steht der Name in der Unterzeile („▶ BiMi“).
*Zugewiesen/Alle* blendet alle Kanäle ein.

**Lautstärke:** Neben jeder Taste sitzt ein Drehregler, von −40 bis +6 dB.
Ganz unten ist „aus“. Bei 0 dB zeigt er nach oben. Das Kopfhörer-Symbol heißt:
Er stellt immer ein, wie laut **Du hörst**, nie wie laut Du sendest. Deine
Sendelautstärke ist *Mikrofon-Gain* und gilt für alle Ziele.

| Bedienung | Wirkung |
| --- | --- |
| Ziehen nach oben / unten | lauter / leiser |
| Mausrad über dem Regler | lauter / leiser |
| Doppelklick | zurück auf 0 dB |
| Pfeiltasten, wenn der Regler gewählt ist | ±1 dB |

- Neben einer **Hören**-Taste regelt er den Kanal.
- Neben einer **Sprechen**-Taste regelt er, wie laut Du **diese Station** hörst,
  egal auf welchem Kanal sie ankommt. Gehört der Kanal keiner Station
  (Konferenzkanal), regelt er den Kanal, gleich wie der Hören-Regler.

Die LED-Reihe in den Hören-Tasten zeigt den eingestellten Wert, keinen Audiopegel. Der Server
speichert die Werte pro Sprechstelle. Der Admin kann die Regler über die Option
*Lautstärken* in den Einstellungen der Sprechstelle sperren.

**Gerufen werden und antworten:** Ruft jemand auf Deinem eigenen Kanal,
leuchtet – wie beim Riedel – **die Sprechen-Kachel des Rufers** gelb, mit
„▶ Name“ darunter (blinkend, solange er spricht). **Diese Kachel halten** =
antworten: Du sprichst auf seinem eigenen Kanal, den er immer hört.

Hat der Rufer keinen eigenen Kanal oder hast Du dafür keine Sprechen-Kachel,
leuchtet stattdessen Deine eigene Hören-Kachel
(„▶ Name · halten zum Antworten“).
**Halten** spricht dann per Direktruf zurück (Auto-Reverse), auch ohne
Sprechrecht. Rufen mehrere, geht die Antwort an alle.

### Live-Sprechmatrix (Admin)

Auf der *Übersicht* und der Seite *Routing* zeigt die Matrix, wer gerade
wohin spricht – die Übersicht für EIC bzw. Kommando.

- Zeilen = Sprechstellen (● online, ○ offline), Spalten = Kanäle, rechts
  *Direkt* für Direktrufe.
- `S` = darf sprechen, `H` = hört.
- **▶** hellrot = Taste gedrückt, kräftig rot = Taste gedrückt und Stimme
  aktiv. Der Spaltenkopf wird rot, sobald jemand auf dem Kanal spricht.
- Grüner Rahmen = eigener Kanal der Sprechstelle.
- Darunter die Liste „**A → Kanal** gehört von …“; hört niemand zu, steht dort
  **„niemand hört zu“**.

### Fernansicht einer Sprechstelle (Admin)

Meldet ein Operator „Ich höre nichts“, klicke auf der Seite *Sprechstellen* in
der *Geräte-Anmeldung* auf **angemeldet** oder bei der Sprechstelle auf
**Fernansicht**. Es öffnet sich dieselbe Oberfläche, die der Operator sieht. Das
geht mit jedem Gerät, auch mit Raspberry Pi und iPhone, weil die Ansicht über
den Server läuft.

- Oben stehen Lautsprecher und Mikrofon am Gerät, der Ton zur und von der
  Sprechstelle und gelb alles, was auffällig leise oder aus ist.
- Regler, *Hören* und *Stumm* wirken sofort an der Sprechstelle, auch wenn sie
  für den Operator gesperrt sind.
- Sprechen ist gesperrt: Aus der Ferne öffnet niemand ein fremdes Mikrofon.
- Lautsprecher und Mikrofon am Gerät werden nur angezeigt. Die
  Systemlautstärke von Mac oder iPhone kennt der Server nicht.

### Steuerung per API (Pi, Stream Deck, Skripte)

Desktop- und Pi-Client bieten lokal dieselben Aktionen wie die Oberfläche:

| Aufruf (POST) | Wirkung |
| --- | --- |
| `/channels/<id>/down`, `/channels/<id>/up` | Sprechen-Kachel halten / loslassen |
| `/channels/<id>/toggle` | Sprechen-Kachel rastend an/aus |
| `/calls/<user>/down`, `/calls/<user>/up` | Direktruf an Teilnehmer halten / loslassen |
| `/reply/down`, `/reply/up` | Dem letzten Direktrufer antworten |

## English

This guide covers setting up GreenLine in the admin UI and operating it at
the stations (web, desktop, iPhone/Android, Pi). The user interface is in
German; this guide names the labels as shown, with the English meaning.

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

1. **Create channels:** *Routing* → *Kanäle* (channels): enter channel ID and
   name → *Kanal speichern* (save channel).
2. **Set up a client:** *Sprechstellen* (stations) → pick one or
   *Sprechstelle hinzufügen* (add station).
   - *Anzeigename* (display name): station name.
   - *Eigener Kanal* (own channel): the station's own channel. Listen is set automatically
     and cannot be deselected on the client.
   - *Sprechmodus* (talk mode): **PTT** for normal operation. *Offen* (open) means an open mic to
     **all** talk channels.
   - Routing table: tick *Hören* (listen) and *Sprechen* (talk, gives a talk
     tile) per channel.
   - *Reihenfolge der Tasten an der Sprechstelle* (tile order): drag & drop or ↑/↓. Applies to talk and
     listen tiles alike; channel IDs stay unchanged. *Nach Kanal-ID sortieren*
     restores ID sorting.
   - *Taste hinzufügen* (add key): extra keys; *Verhalten* (mode) *Tastend*
     (momentary) or *Rastend* (latching); *Exklusiv* (exclusive) silences every other talk path of the station while active.
   - *Sprechstelle speichern* (save).
3. **Change a device's ID:** edit *ID* in the client editor and save;
   the connected device takes over the new ID.
4. **Prepare offline, then assign a device:** stations can be set up completely
   before a device exists. Once a device registers, it appears on the
   *Sprechstellen* page under *Geräte-Anmeldung*. Pick the prepared station in
   the *Sprechstelle* column and the device takes over all its settings. This is
   also how to swap a broken device. Restart apps and Pis with an older version
   once afterwards.
5. **Delete a client:** *Einstellungen löschen*. Offline clients leave the
   list; connected clients stay visible while online.

**Clean start:** stop the server, rename `intercom-state.json` in the repo
folder (e.g. to `intercom-state.backup.json`), start the server. It starts
with the default channels; clients enroll again.

### Operating a station

The UI has two tile areas.

**Sprechen** (talk) – one tile per channel the station may talk on:

| Gesture | Effect |
| --- | --- |
| Hold | Talk on this channel while pressed (tile red) |
| Double-tap | Latch: stays open (tile red, "gerastet") |
| Tap a latched tile | Close it |

Several tiles can be open at once. *Stumm* (mute) locks all talk tiles. In
*Offen* (open) talk mode a green "Mikrofon offen · LIVE" bar appears; tapping it returns to PTT.

**Hören** (listen) – one tile per channel:

| Look | Meaning |
| --- | --- |
| Bright text, blue LEDs | Listening; tap to toggle |
| Gray text, "aus" (off) | Not listening |
| White frame, "eigener Kanal" | Own channel: always listened, shown first |
| Yellow ring | Someone keyed this channel |
| Blinking yellow | … and is speaking |
| Yellow fill | A call on a channel you are **not** listening to: tap to listen |

While someone talks, the subline shows the name ("▶ BiMi").
*Zugewiesen/Alle* (assigned/all) shows every channel.

**Volume:** every key has a knob next to it, from −40 to +6 dB, with "aus" (off) at
the bottom. At 0 dB it points straight up. Drag it up or down, scroll over it,
double-click for 0 dB, or use the arrow keys (±1 dB). The headphones symbol
means it always sets how loud **you hear**, never how loud you send. Your send
level is *Mikrofon-Gain* and applies to every destination.

- Next to a **Hören** key it sets the channel level.
- Next to a **Sprechen** key it sets how loud you hear **that station**, whichever
  channel it arrives on. If no station owns the channel (party line), it sets
  the channel level, same as the listen knob.

The LED row on listen keys shows the setting, not an audio level. The server stores the
values per station. The admin can lock the knobs by turning off *Lautstärken* (volumes).

**Being called and replying:** when someone calls on your own channel,
**the caller's talk tile** lights yellow, Riedel-style, with "▶ Name"
underneath (blinking while they speak). **Hold that tile** to reply: you
talk on their own channel, which they always hear.

If the caller has no own channel, or you have no talk tile for it, your own
listen tile lights instead ("▶ Name · halten zum Antworten"). **Holding** it talks
back as a direct call (auto-reverse), even without talk rights. With several
callers the reply goes to all of them.

### Live talk matrix (admin)

On *Übersicht* (dashboard) and the *Routing* page the matrix shows who is talking
where – the overview for the EIC or command position.

- Rows = stations (● online, ○ offline), columns = channels, *Direkt* on
  the right for direct calls.
- `S` = may talk, `H` = listens.
- **▶** light red = key pressed, strong red = key pressed with voice. A
  column header turns red while anyone talks on that channel.
- Green frame = the station's own channel.
- Below: "**A → channel** gehört von …" (heard by); if nobody listens it shows
  **"niemand hört zu"**.

### Remote view of a station (admin)

When an operator reports "I can't hear anything", click **angemeldet**
(enrolled) under *Geräte-Anmeldung* on the *Sprechstellen* page, or
**Fernansicht** (remote view) on the station. It opens the same panel the
operator sees and works for every device, including the Pi and the iPhone,
because it runs through the server.

- The top shows the device's speaker and mic gain, the audio to and from the
  station, and in yellow everything that is unusually quiet or off.
- Knobs, *Hören* and *Stumm* take effect on the station at once, even if they
  are locked for the operator.
- Talking is blocked: nobody can open someone else's microphone remotely.
- Device speaker and mic gain are display only. The server does not know the
  system volume of a Mac or iPhone.

### Control via API (Pi, Stream Deck, scripts)

Desktop and Pi clients expose the same actions locally:

| Request (POST) | Effect |
| --- | --- |
| `/channels/<id>/down`, `/channels/<id>/up` | Hold / release a talk tile |
| `/channels/<id>/toggle` | Latch / unlatch a talk tile |
| `/calls/<user>/down`, `/calls/<user>/up` | Hold / release a direct call |
| `/reply/down`, `/reply/up` | Reply to the last direct caller |
