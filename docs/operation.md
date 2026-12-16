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
   - Routing-Tabelle: pro Kanal *Hören* und *Sprechen* anhaken. Ohne
     *Sprechen* ist die Taste nur zum Hören.
   - *Reihenfolge der Tasten an der Sprechstelle*: Reihenfolge per Drag & Drop
     oder ↑/↓. Die Kanal-IDs
     ändern sich nicht. *Nach Kanal-ID sortieren* stellt die
     Sortierung nach ID wieder her.
   - *Taste hinzufügen*: Sondertasten, *Verhalten* = *Tastend* oder
     *Rastend*. *Exklusiv* = während die Taste aktiv ist, schweigen alle
     anderen Sprechwege dieser Sprechstelle.
   - *Sprechstelle speichern*.
   - **Programmton im Ohr (IFB):** Das n-1 oder PGM kommt über eine eigene
     4-Draht-Sprechstelle herein, die nur auf ihrem Kanal *spricht*. Wer es
     hören soll, bekommt dort *Hören* und unter *Weitere Einstellungen* → *IFB*
     den Haken *IFB eingeschaltet*. *Programm* ist der Kanal, der leiser wird,
     *Unterbrechung* der eigene Kanal, auf dem gerufen wird. Gedimmt wird,
     solange jemand dort die Sprechtaste hält. Beispiel Moderator (14) mit
     n-1 (60): Programm 60, Unterbrechung 14, 24 dB. Die Leitung gehört auf
     PCM 48, sonst läuft der Programmton durch Noise Gate und Kompressor. Die
     Programm-Taste leuchtet nicht gelb, ihr Regler stellt die Lautstärke.
   - **ON-AIR-Taste für Kommentatoren:** *ON-AIR-Leitung* ist der Kanal der
     4-Draht-Sprechstelle, deren Ausgang aufs Tonpult geht, meist dieselbe
     Leitung, über die das Programm kommt. Die Sprechstelle bekommt dann die Taste
     **ON AIR**. Auf diesem Kanal darf sie kein *Sprechen* haben, sonst geht
     auch eine Sprechtaste auf Sendung. Stelle die Sprechstelle auf PCM 48 und
     *PTT*. Was vom Pult zurückkommt, muss ein n-1 ohne den Kommentator sein,
     sonst hört er sich verzögert selbst.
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

Jeder Kanal hat **eine Taste** zum Sprechen und Hören, daneben sitzt ein
Drehregler für die Hörlautstärke.

![Kanal-Tasten einer Sprechstelle](assets/client-ui/desktop-operator-console.png)

| Geste | Wirkung |
| --- | --- |
| Taste halten | Sprechen auf diesem Kanal, solange gedrückt (rot) |
| Taste doppeltippen | Rastend: bleibt offen (rot, „gerastet“) |
| Rastende Taste antippen | Wieder schließen |
| Regler ziehen oder Mausrad | Lauter / leiser, von −40 bis +6 dB, ganz unten „aus“ |
| Regler antippen | Mithören aus / an |
| Regler doppeltippen | Zurück auf 0 dB |
| Pfeiltasten, wenn der Regler gewählt ist | ±1 dB, Eingabetaste: Mithören aus / an |

Mehrere Tasten können gleichzeitig offen sein. Bei *Stumm* ist das Sprechen
gesperrt. Steht die Sprechstelle auf *Offen*, erscheint unten
der grüne Balken „Mikrofon offen · LIVE“; Antippen schaltet zurück auf PTT.

| Darstellung | Bedeutung |
| --- | --- |
| Blaue LEDs | Kanal wird gehört |
| Graue LEDs, „aus“ | Kanal wird nicht mitgehört |
| Grüne LEDs | Taste einer Sprechstelle: Du hörst sie, sobald sie Dich ruft |
| Graue LEDs ohne Text | Diese Sprechstelle kannst Du rufen, sie Dich aber nicht |
| Blaue LEDs, „Mithören“ | Du hörst zusätzlich, was andere zu dieser Sprechstelle sagen |
| Gestrichelter Rahmen, „nur Hören“ | Kein Sprechrecht; Antippen schaltet das Mithören aus / an |
| Gelber Rahmen, „▶ Name“ | Jemand spricht auf dieser Konferenz oder 4-Draht-Leitung |
| Gelbe Fläche, „▶ Name“ | Ruf an Dich, oder auf einem Kanal, den Du nicht mithörst |
| Gelb blinkend | … und spricht gerade |

*Zugewiesen/Alle* blendet alle Kanäle ein.

**Lautstärke:** Der Regler stellt immer ein, wie laut **Du hörst**, nie wie laut
Du sendest. Deine Sendelautstärke ist *Mikrofon-Gain* und gilt für alle Ziele.
Gehört der Kanal einer Station, regelt er diese Station, egal auf welchem Kanal
sie ankommt, und alles andere auf ihrem Kanal. Die LED-Reihe zeigt den
eingestellten Wert, keinen Audiopegel. Der Server speichert die Werte pro
Sprechstelle. Der Admin kann die Regler über die Option *Lautstärken* sperren.

Ruft jemand eine andere Sprechstelle, bleibt deren Taste bei Dir dunkel, auch
wenn Du ihren Kanal mithörst.

**Gerufen werden und antworten:** Ruft jemand auf Deinem eigenen Kanal,
leuchtet – wie beim Riedel – **die Taste des Rufers** gelb. **Diese Taste
halten** = antworten: Du sprichst auf seinem eigenen Kanal, den er immer hört.

Hat der Rufer keinen eigenen Kanal oder hast Du dafür keine Taste, erscheint am
Ende die Taste **Antworten** mit seinem Namen. **Halten** spricht dann per
Direktruf zurück (Auto-Reverse), auch ohne Sprechrecht. Rufen mehrere, geht die
Antwort an alle. Sonst hat der eigene Kanal keine Taste, er wird immer gehört.

**ON AIR (Kommentatoren):** Die Taste gibt es nur, wenn im Admin eine
ON-AIR-Leitung eingetragen ist. Sie liegt immer unten.

| Aktion | Wirkung |
| --- | --- |
| Antippen | Das Mikrofon geht aufs Pult, die Taste wird rot |
| Noch einmal antippen | Mikrofon zu |
| Dabei eine Sprechtaste halten oder rasten | Das Mikrofon geht **nur** dorthin, nicht auf Sendung. Die Taste zeigt „unterbrochen“. Danach ist es von selbst wieder auf Sendung |
| *Stumm* | Schaltet ON AIR aus |

Rot heißt: Der Server hat es bestätigt. Ob am Pult der Regler offen ist, weiß
GreenLine nicht. Nach einem Neustart oder einer verlorenen Verbindung (länger als
etwa 3 Sekunden) ist ON AIR **immer aus** und muss neu gedrückt werden.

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
| `/channels/<id>/down`, `/channels/<id>/up` | Taste halten / loslassen |
| `/channels/<id>/toggle` | Taste rastend an/aus |
| `/on-air/on`, `/on-air/off`, `/on-air/toggle` | ON AIR an / aus / wechseln |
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
   - Routing table: tick *Hören* (listen) and *Sprechen* (talk) per channel.
     Without *Sprechen* the key is listen-only.
   - *Reihenfolge der Tasten an der Sprechstelle* (key order): drag & drop or ↑/↓.
     Channel IDs stay unchanged. *Nach Kanal-ID sortieren*
     restores ID sorting.
   - *Taste hinzufügen* (add key): extra keys; *Verhalten* (mode) *Tastend*
     (momentary) or *Rastend* (latching); *Exklusiv* (exclusive) silences every other talk path of the station while active.
   - *Sprechstelle speichern* (save).
   - **Program in the ear (IFB):** the n-1 (mix-minus) or program feed comes in
     through a 4-wire station of its own that only *talks* on its channel. The
     listener gets *Hören* there and, under *Weitere Einstellungen* (more
     settings) → *IFB*, the tick *IFB eingeschaltet* (IFB on). *Programm* is the
     channel that gets quieter, *Unterbrechung* (interrupt) the station's own
     channel on which it is called. It stays dimmed while someone holds the talk
     key there. Example presenter (14) with n-1 (60): program 60, interrupt 14,
     24 dB. Set the line to PCM 48, otherwise program sound passes the noise gate
     and compressor. The program key does not light yellow; its knob sets the
     volume.
   - **ON AIR key for commentators:** *ON-AIR-Leitung* (on-air line) is the
     channel of the 4-wire station whose output goes to the sound desk, usually
     the line that brings the program in. The station then gets the key
     **ON AIR**. It must not have *Sprechen* (talk) on that channel, otherwise a
     talk key goes on air too. Set the station to PCM 48 and *PTT*. What comes
     back from the desk must be a mix-minus without the commentator, otherwise
     they hear themselves delayed.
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

Every channel has **one key** for talking and listening, with a knob for the
listening volume next to it.

![Channel keys of a station](assets/client-ui/desktop-operator-console.png)

| Gesture | Effect |
| --- | --- |
| Hold the key | Talk on this channel while pressed (red) |
| Double-tap the key | Latch: stays open (red, "gerastet") |
| Tap a latched key | Close it |
| Drag the knob or scroll over it | Louder / quieter, −40 to +6 dB, "aus" (off) at the bottom |
| Tap the knob | Listening off / on |
| Double-tap the knob | Back to 0 dB |
| Arrow keys on a focused knob | ±1 dB, Enter: listening off / on |

Several keys can be open at once. *Stumm* (mute) locks talking. In
*Offen* (open) talk mode a green "Mikrofon offen · LIVE" bar appears; tapping it returns to PTT.

| Look | Meaning |
| --- | --- |
| Blue LEDs | Listening to the channel |
| Gray LEDs, "aus" (off) | Not listening |
| Green LEDs | A station's key: you hear it as soon as it calls you |
| Gray LEDs without text | You can call this station, but it cannot call you |
| Blue LEDs, "Mithören" (monitoring) | You also hear what others say to this station |
| Dashed frame, "nur Hören" (listen only) | No talk rights; tap to switch listening off / on |
| Yellow ring, "▶ Name" | Someone is talking on this conference or 4-wire line |
| Yellow fill, "▶ Name" | A call to you, or on a channel you are not listening to |
| Blinking yellow | … and is speaking |

*Zugewiesen/Alle* (assigned/all) shows every channel.

**Volume:** the knob always sets how loud **you hear**, never how loud you send.
Your send level is *Mikrofon-Gain* and applies to every destination. If a
station owns the channel, the knob sets that station, whichever channel it
arrives on, and everything else on its channel. The LED row shows the setting, not an audio
level. The server stores the values per station. The admin can lock the knobs by
turning off *Lautstärken* (volumes).

When someone calls another station, that station's key stays dark on your panel,
even if you monitor its channel.

**Being called and replying:** when someone calls on your own channel,
**the caller's key** lights yellow, Riedel-style. **Hold that key** to reply: you
talk on their own channel, which they always hear.

If the caller has no own channel, or you have no key for it, the key
**Antworten** (reply) appears at the end with their name. **Holding** it talks
back as a direct call (auto-reverse), even without talk rights. With several
callers the reply goes to all of them. Otherwise the own channel has no key; it
is always listened to.

**ON AIR (commentators):** the key only exists if the admin has set an on-air
line. It is always at the bottom.

| Action | Effect |
| --- | --- |
| Tap | The microphone goes to the desk, the key turns red |
| Tap again | Microphone closed |
| Meanwhile hold or latch a talk key | The microphone goes **only** there, not on air. The key shows "unterbrochen" (interrupted). Afterwards it is back on air by itself |
| *Stumm* (mute) | Switches ON AIR off |

Red means the server has confirmed it. GreenLine does not know whether the fader
at the desk is open. After a restart or a lost connection (longer than about
3 seconds) ON AIR is **always off** and has to be pressed again.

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
| `/channels/<id>/down`, `/channels/<id>/up` | Hold / release a key |
| `/channels/<id>/toggle` | Latch / unlatch a key |
| `/on-air/on`, `/on-air/off`, `/on-air/toggle` | ON AIR on / off / switch |
| `/calls/<user>/down`, `/calls/<user>/up` | Hold / release a direct call |
| `/reply/down`, `/reply/up` | Reply to the last direct caller |
