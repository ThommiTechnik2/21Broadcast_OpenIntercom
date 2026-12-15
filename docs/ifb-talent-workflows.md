# Workflow-Design für IFB von Moderatoren und Reportern / IFB Workflow Design For Presenters And Reporters

[Deutsch](#deutsch) | [English](#english)

## Deutsch

Dieses Dokument ist das Ergebnis des Workflow-Designs für GOU-69. Es macht aus
den aktuellen Routing-Bausteinen von GreenLine praktische Vorlagen für
Veranstaltungen: für Moderatoren/Reporter, Schiedsrichter, Regie, Produktion, PA und
Programmton.

### Aktuelle Bausteine

Das Design nutzt diese vom Server verwalteten Bausteine:

- `listen`: Kanäle, die ein Client hört.
- `tx`: reguläre/Standard-Sprechkanäle.
- `talk_mode`: `muted`, `ptt` oder `open` für den regulären Mikrofonweg.
- `buttons`: auf dem Server konfigurierte dedizierte Aktionen. Wichtige
  Aktionen sind hier `transmit`, `alert`, `set_talk_mode`, `route_edit` und
  `apply_preset`.
- `ifb`: Programm-Ducking auf Hörerseite mit `{enabled, program, interrupt,
  duck_gain}`.
- `priority_channels`: Prioritäts-Ducking auf Quellseite, auf Kanäle bezogen.
- `emergency`: Notfall-Override auf Quellseite, an alle oder an ausgewählte
  Gruppen.
- `direct call`: sofortiges Audio an einen bestimmten Benutzer, optional mit
  Ducking beim Empfänger.
- `alerts`: sichtbare Rufe an einen Benutzer oder an die aktiven Hörer eines
  Kanals.
- `lockout`: vom Admin verwaltete Berechtigungen für lokale Bedienelemente des
  Clients.
- `stereo`: Panorama-Regler auf Hörerseite für unterstützte Empfangs-Codecs.
- Rolle `bridge`: Software-Client für Programmeingang, PA-Ausgang, vMix oder
  Workflows mit virtuellen Audiokabeln.

Faustregel: Kanäle für Gruppen und wiederkehrende Abläufe, Direktrufe für
Unterbrechungen oder Antworten unter vier Augen, Notfall nur für
sendekritischen Override.

### Empfohlener Kanalplan

Diese IDs sind Beispiele. Wichtig ist, dass die Bedeutung eines Kanals über
Presets und Vorlagen hinweg gleich bleibt.

| Kanal | Name | Zweck |
| --- | --- | --- |
| `0` | open | Offener Standard-Intercomkanal für neu angemeldete Bediener. Wird er gelöscht, bleibt er weg und neue Geräte starten ohne Kanäle. |
| `1` | Program | Sauberer Programmton für das IFB von Moderatoren/Reportern. Meist von einem Bridge-Eingang. |
| `2` | Production PL | Regie, Produktion, technische Crew. |
| `3` | Referee PL | Reguläre GreenLine-Kommunikation des Schiedsrichter-Teams. |
| `4` | Director IFB | Unterbrechung durch die Regie an Moderatoren/Reporter/Schiedsrichter. |
| `5` | Producer Cue | Ansagen nur von der Produktion an Moderatoren/Reporter oder Floor. |
| `6` | PA | Weg zum PA-Bridge-Ausgang. Als gefährlich behandeln und absichern. |
| `7` | Utility | Reservekanal für Halle, Sanitäter, Replay oder Aufnahmeleitung. |

Ein Notfallkanal gehört bewusst nicht zum Standard-Kanalplan. GreenLine hat
einen eigenen Notfall-Override-Weg, der die normale Hörzugehörigkeit umgeht.
Notfall sollte deshalb standardmäßig nicht als gewöhnlicher Bedienerkanal
abgebildet werden.

Kanal `1` sollte ein sauberer Programmton sein. Ist das Regiemikrofon schon im
Programm, bevor es in GreenLine ankommt, lässt sich „Programm minus Regie“ in
GreenLine nicht garantieren. Wann immer möglich einen sauberen Programmton
einspeisen.

### Rollen-Vorlagen

#### Regie

Zweck: steuert die Kommunikation der Sendung, unterbricht Moderatoren/Reporter, erreicht
die PA nur, wenn das ausdrücklich konfiguriert ist.

Empfohlene Konfiguration:

- `listen`: `[1, 2, 3, 5]`
- `tx`: `[2]`
- `talk_mode`: `ptt`
- `priority_channels`: `[2, 4]`
- `buttons`:
  - `talent`: tastendes Senden auf Kanal `4`, `duck=true`
  - `producer`: tastendes Senden auf Kanal `5`
  - `pa`: abgesichertes/rastendes Senden auf Kanal `6`
  - `reply`: Direktantwort an den letzten Anrufer, sobald die
    Client-Oberfläche das sauber anbietet
- `vol`: Programm leise genug, damit es das GreenLine-Talkback nicht
  überdeckt, zum Beispiel `{"1":0.55,"2":1.0,"3":0.8,"5":0.8}`
- `lockout`: lokale Lautstärken erlauben; Routing, IFB, Tasten, Codec und
  PA-Weg während der Sendung sperren.

#### Produktion

Zweck: steuert Ansagen und Produktionsabstimmung, ohne Moderatoren/Reporter jedes Mal zu
unterbrechen.

Empfohlene Konfiguration:

- `listen`: `[1, 2, 5]`
- `tx`: `[2]`
- `talk_mode`: `ptt`
- `buttons`:
  - `cue`: tastendes Senden auf Kanal `5`, `duck=true`
  - `director`: direktes Senden an den Regie-Benutzer, `duck=false`
  - `alert-talent`: Ruf an den Moderatoren-/Reporter-Kanal oder ausgewählte Moderatoren/Reporter
- `vol`: `{"1":0.5,"2":1.0,"5":0.9}`

Ansagen der Produktion sollten sich den IFB-Kanal der Regie nicht teilen, außer
beide Rollen müssen genau dasselbe Unterbrechungsverhalten haben. Halte die
Produktionsansagen getrennt, damit Moderatoren/Reporter sehen und hören, ob die
Unterbrechung von der Regie oder von der Produktion kommt.

#### Moderatoren/Reporter

Zweck: Programmton hören und Unterbrechungen empfangen. Meist nur hörend.

Empfohlene Konfiguration:

- `listen`: `[1, 4, 5]`
- `tx`: `[]`
- `talk_mode`: `muted`
- `ifb`: `{"enabled":true,"program":[1],"interrupt":[4,5],"duck_gain":0.125}`
- `buttons`:
  - optional `reply`: tastendes Direktsenden an den letzten Anrufer oder die
    Regie
  - optional `ack`: sichtbaren Ruf bestätigen
- `stereo`: optional. Programm links und Unterbrechungen rechts, für Bediener,
  die räumliche Trennung bevorzugen:
  `{"enabled":true,"channel_pan":{"1":-0.6,"4":0.7,"5":0.7}}`
- `lockout`: nur lokale Lautstärke erlauben. Kanäle, Sprechmodus, Tasten, IFB,
  Codec, Priorität und lokale API sperren, außer das Moderatoren-/Reporter-Gerät wird betreut.

„Moderator/Reporter hört nur“ sollte eine echte Server-Konfiguration sein, keine bloße
Konvention in der Oberfläche. Leeres `tx` plus `talk_mode=muted` verhindert
versehentliches reguläres Senden. Eine dedizierte, vom Server verwaltete
Antworttaste kann die Stummschaltung trotzdem umgehen, wenn sie bewusst so
konfiguriert ist.

#### Schiedsrichter

Zweck: reguläre Kommunikation im Schiedsrichter-Team plus kontrollierte Wege zu
Regie und PA.

Empfohlene Konfiguration:

- `listen`: `[3, 4]`
- `tx`: `[3]`
- `talk_mode`: `ptt`
- `buttons`:
  - `director`: tastendes Direktsenden an den Regie-Benutzer oder Kanal `4`
  - `pa`: tastendes Senden auf Kanal `6`, meist mit mechanischem Schutz
  - `alert-director`: sichtbarer Ruf an die Regie
- `ifb`: optional.
  `{"enabled":true,"program":[3],"interrupt":[4],"duck_gain":0.2}` verwenden,
  wenn die Regie das Gespräch der Schiedsrichter absenken soll.
- `lockout`: Routen und Tasten sperren. Lokale Lautsprecher-Lautstärke
  erlauben.

Auf dem Eis oder dem Spielfeld dedizierte Tasten für alternative Wege
verwenden. Die reguläre PTT sollte nur ans Schiedsrichter-Team gehen, damit
das Muskelgedächtnis verlässlich bleibt.

#### Programm-Bridge-Eingang

Zweck: sauberen Programmton in GreenLine einspeisen.

Empfohlene Konfiguration:

- Client-Rolle: `bridge`
- Bridge-Modus: `input`
- `listen`: `[]`
- `tx`: `[1]`
- `talk_mode`: `open`
- Codec: `pcm48` im LAN oder ein hohes Opus-Profil, wenn die Bandbreite es
  erfordert
- Verarbeitung: nur zurückhaltende Normalisierung, keine aggressive
  Sprachbereinigung
- `lockout`: vom Admin verwaltet

Der Programmeingang sollte kein Mikrofonprofil verwenden. Behandle ihn wie
Produktionsaudio: stabiler Pegel, niedriger Rauschboden und keine
Sprachisolation, außer die Quelle braucht sie wirklich.

Für einen vMix- oder Hallen-Audiorechner mit mehreren Zuspielungen `bridge-app`
verwenden, statt einzelne Bridge-Terminals zu starten. Lege eine
`input`-Route für das Programm und getrennte `output`-Routen für PA,
Produktions-Abhöre, Recorder oder Stream-Zuspielungen an.

#### PA-Bridge-Ausgang

Zweck: ausgewähltes GreenLine-Audio auf eine physische PA, einen vMix-Eingang,
ein virtuelles Audiokabel oder das Mischpult der Halle geben.

Empfohlene Konfiguration:

- Client-Rolle: `bridge`
- Bridge-Modus: `output`
- `listen`: `[6]`
- `tx`: `[]`
- `talk_mode`: `muted`
- Codec: `pcm48`
- `lockout`: vollständig vom Admin verwaltet

Die PA sollte ein eigener Kanal mit ausdrücklichen Tasten sein. PA nicht in die
normalen Hör-/TX-Routen der Produktion legen. Deutliche Admin-Warnungen
einbauen, wenn ein Client, der keine Bridge ist, reguläres TX auf die PA hat
oder `talk_mode=open` mit PA in `tx`.

### Workflow-Muster

#### Unterbrechung durch die Regie

Für die normale Unterbrechung von der Regie an Moderatoren/Reporter das IFB auf
Hörerseite nutzen:

- Moderatoren/Reporter `ifb.program`: `[1]`
- Moderatoren/Reporter `ifb.interrupt`: `[4]`
- Regie-Taste `talent`: Senden auf Kanal `4`, `duck=true`

So bleiben die Clients schlank: Der Server erkennt aktives Interrupt-Audio und
senkt nur die Programmkanäle dieses Hörers ab. Das funktioniert auch für
mehrere Moderatoren-/Reporter-Geräte gleichzeitig.

Direktruf mit `duck=true` nur verwenden, wenn die Regie eine einzelne Person
unterbrechen will, ohne alle Hörer des Regie-IFB-Kanals zu erreichen.

#### Exklusive Taste: Dauer-TX zu Kameras/AL, Taste zum Moderator

Typischer Fall für die Regie: Kameras und Aufnahmeleitung sollen sie
dauerhaft hören, der Moderator nur auf Tastendruck, und dann *ohne* dass die
Kameras mithören.

- Reguläres `tx` der Regie: Kanal für Kameras/AL, `talk_mode`: `open`
- Regie-Taste `moderator`: Senden auf den Moderatoren-/Reporter-IFB-Kanal,
  `exclusive: true`

Solange eine exklusive Taste gedrückt ist, schweigen der reguläre Weg und alle
nicht exklusiven Tasten. Mehrere gleichzeitig gedrückte exklusive Tasten
werden zusammengezählt. Direktrufe und die Antworttaste bleiben unberührt.
Beim Loslassen ist der Dauer-TX sofort wieder offen. In der Admin-Oberfläche
ist das die Checkbox „Exclusive“ im Tasten-Editor.

```json
{"id":"moderator","label":"Moderator","mode":"momentary","exclusive":true,
 "actions":[{"type":"transmit","channels":[4],"users":[],"duck":true}]}
```

#### Ansagen nur von der Produktion

Den Produktionsansagen einen eigenen Interrupt-Kanal geben:

- Moderatoren/Reporter `ifb.interrupt`: `[4, 5]`
- Produktions-Taste `cue`: Senden auf Kanal `5`
- Regie-Taste `talent`: Senden auf Kanal `4`

Beide Kanäle können das Programm absenken, bleiben aber in der
Admin-Oberfläche sichtbar und getrennt steuerbar.

#### Programm minus Regie

Die zuverlässige Umsetzung ist saubere Quellenhygiene:

- Die Programm-Bridge sendet sauberes Programm auf Kanal `1`.
- Die Regie spricht auf Kanal `4`, nicht in den Eingang der Programm-Bridge.
- Moderatoren/Reporter hören Kanal `1` als Programm und Kanal `4` als Interrupt.

Enthält der Programmton schon Regie-Ansagen, bevor er den Server erreicht, kann
GreenLine sie ohne eine spätere Funktion zur Quellentrennung nicht entfernen.

#### Antwort an die Regie

Für Antworten unter vier Augen den Verlauf der Direktrufe nutzen:

- Die Regie ruft den Moderator/Reporter direkt mit `duck=true`.
- Der Moderatoren-/Reporter-Client merkt sich den letzten Anrufer im Zustand.
- Die Antworttaste des Moderators/Reporters sendet direkt an den letzten Anrufer.

Bei Hardware-Clients mit kleinem Display sollte die Antworttaste vom Server
verwaltet und als dedizierte Tastenaktion angeboten werden. Der Client sollte
den Namen des letzten Anrufers anzeigen, wenn er kann, maßgeblich bleibt aber
der Server.

#### Moderatoren/Reporter nur hörend

All das zusammen verwenden:

- `tx`: `[]`
- `talk_mode`: `muted`
- `lockout.allow_talk_mode`: `false`
- `lockout.allow_channels`: `false`
- `lockout.allow_buttons`: `false`
- optional eine vom Server verwaltete Taste `reply`, wenn Talkback erlaubt ist

Das verhindert versehentliches Mikrofon-Routing und lässt trotzdem vom Admin
gesteuerte Ausnahmen zu.

#### Schiedsrichter an die PA

Eine dedizierte Taste verwenden, niemals reguläres TX:

- Reguläres `tx` der Schiedsrichter: `[3]`
- Schiedsrichter-Taste `pa`: Senden auf Kanal `6`
- PA-Bridge `listen`: `[6]`
- Eine Routing-Warnung ausgeben, wenn Kanal `6` in einer normalen `tx`-Liste
  auftaucht.

Tastender Modus wird empfohlen. Eine rastende PA sollte ein mechanisch
geschütztes Bedienelement oder eine Bestätigung durch den Admin in der
Oberfläche erfordern.

#### Notfall-Override

Für sendekritische Durchsagen den eingebauten Notfall-Override nutzen:

- an alle Clients oder an ausgewählte Kanalgruppen
- `mute_others=true` setzen, wenn Verständlichkeit wichtiger ist als der
  Erhalt des Programmtons
- sonst einen niedrigen `duck_gain` verwenden, zum Beispiel `0.10`
- Quelle und aktiven Notfallzustand auf allen Clients anzeigen

Notfall nicht als einfach nur lauteren Kanal abbilden. Notfall sollte die
normale Hörzugehörigkeit umgehen und sichtbar anders aussehen.

### Empfohlenes Preset

Das folgende Preset ist ein Ausgangspunkt für eine kleine Sendung mit Regie,
Produktion, einem Moderator/Reporter, zwei Schiedsrichtern, einer Programm-Bridge und
einer PA-Bridge. Die Benutzer-IDs durch die tatsächlich verwendeten Aliase
ersetzen.

```json
{
  "id": "small-show-ifb",
  "name": "Small Show IFB",
  "clients": [
    {
      "user_id": 1,
      "name": "Director",
      "listen": [1, 2, 3, 5],
      "tx": [2],
      "vol": {"1":0.55,"2":1.0,"3":0.8,"5":0.8},
      "codec": "pcm48",
      "talk_mode": "ptt",
      "priority_channels": [2, 4],
      "buttons": [
        {"id":"talent","label":"Presenter","mode":"momentary","actions":[{"type":"transmit","channels":[4],"users":[],"duck":true}]},
        {"id":"producer","label":"Producer","mode":"momentary","actions":[{"type":"transmit","channels":[5],"users":[],"duck":false}]},
        {"id":"pa","label":"PA","mode":"momentary","actions":[{"type":"transmit","channels":[6],"users":[],"duck":false}]}
      ]
    },
    {
      "user_id": 2,
      "name": "Producer",
      "listen": [1, 2, 5],
      "tx": [2],
      "vol": {"1":0.5,"2":1.0,"5":0.9},
      "codec": "pcm48",
      "talk_mode": "ptt",
      "buttons": [
        {"id":"cue","label":"Cue","mode":"momentary","actions":[{"type":"transmit","channels":[5],"users":[],"duck":true}]}
      ]
    },
    {
      "user_id": 10,
      "name": "Presenter",
      "listen": [1, 4, 5],
      "tx": [],
      "vol": {"1":1.0,"4":1.0,"5":0.9},
      "codec": "pcm48",
      "talk_mode": "muted",
      "ifb": {"enabled":true,"program":[1],"interrupt":[4,5],"duck_gain":0.125},
      "stereo": {"enabled":true,"channel_pan":{"1":-0.6,"4":0.7,"5":0.7}},
      "lockout": {
        "allow_channels": false,
        "allow_volumes": true,
        "allow_codec": false,
        "allow_talk_mode": false,
        "allow_priority": false,
        "allow_buttons": false,
        "allow_ifb": false,
        "allow_device_selection": true,
        "allow_local_api": false
      }
    },
    {
      "user_id": 20,
      "name": "Ref 1",
      "listen": [3, 4],
      "tx": [3],
      "codec": "pcm48",
      "talk_mode": "ptt",
      "buttons": [
        {"id":"director","label":"Director","mode":"momentary","actions":[{"type":"transmit","channels":[],"users":[1],"duck":false}]},
        {"id":"pa","label":"PA","mode":"momentary","actions":[{"type":"transmit","channels":[6],"users":[],"duck":false}]}
      ]
    },
    {
      "user_id": 21,
      "name": "Ref 2",
      "listen": [3, 4],
      "tx": [3],
      "codec": "pcm48",
      "talk_mode": "ptt"
    },
    {
      "user_id": 90,
      "name": "Program Bridge",
      "role": "bridge",
      "listen": [],
      "tx": [1],
      "codec": "pcm48",
      "talk_mode": "open"
    },
    {
      "user_id": 91,
      "name": "PA Bridge",
      "role": "bridge",
      "listen": [6],
      "tx": [],
      "codec": "pcm48",
      "talk_mode": "muted"
    }
  ]
}
```

### Empfohlene Vorlagen

Vorlagen-IDs sollten die Rolle beschreiben, nicht eine bestimmte Person:

- `director-show-control`
- `producer-cue`
- `talent-ifb-listen-only`
- `referee-field`
- `program-bridge-input`
- `pa-bridge-output`

Zuerst Vorlagen auf die angemeldeten Geräte anwenden, danach ein Preset, das
die Kanal- und Tastenbelegung für die ganze Sendung setzt.

### Anforderungen an die Admin-Oberfläche

Diese Oberflächen sind nötig, damit die Workflows im Betrieb funktionieren:

- Seite für Presets/Vorlagen: rollenorientierte Vorlagen mit Vorschau vor dem
  Anwenden.
- Client-Editor: IFB-Programm/Interrupt, Tasten, Lockout, Stereo und
  Bridge-Rolle müssen strukturierte Felder bleiben, kein rohes JSON.
- Routing-Seite: reguläres TX getrennt vom Hören anzeigen und PA-/Notfall-Wege
  markieren, wenn sie als normales TX konfiguriert sind.
- Dashboard: aktiven IFB-Zustand, aktive Direktrufe, Notfallquelle und Status
  der Bridge-Ein-/Ausgänge anzeigen.
- Client-Oberfläche: aktuelle Kanalliste, aktive Interrupt-Quelle, sichtbare
  Rufe und, wo unterstützt, letzten Anrufer/Antwortzustand anzeigen.

### Lücken und Folgearbeiten

Bereits abgedeckt oder größtenteils abgedeckt:

- Direktrufe und Antwort-Routing: GOU-65.
- Rufe und erweiterte Tastenaktionen: GOU-66/GOU-67.
- Notfall-Override: im Server-/Admin-Modell umgesetzt.
- Broadcast-Bridge und Programm-/PA-Audio: GOU-62.
- Plattformübergreifende Bridge-App für mehrere Routen: GOU-62.
- Feinschliff der Bedienung von Presets/Vorlagen: GOU-77.

Offene Umsetzungslücken:

1. Mitgelieferte Workflow-Presets/-Vorlagen. Der Admin sollte optionale,
   eingebaute Vorlagen für Regie, Produktion, Moderatoren-/Reporter-IFB, Schiedsrichter,
   Programm-Bridge und PA-Bridge mitbringen, statt dass Bediener dieses Design
   von Hand nachbauen müssen.
2. Warnungen zur Routing-Prüfung. Server bzw. Admin-Zustand sollten warnen,
   wenn typische Workflow-Fehler erkannt werden: PA im regulären TX,
   Moderatoren-/Reporter-IFB aktiv ohne Programmkanal, Interrupt-Kanäle nicht in `listen`,
   Programm-Bridge nicht im offenen Sprechmodus oder ein nur hörendes
   Moderatoren-/Reporter-Gerät, das lokal noch bearbeitbar ist.
3. Bedienhilfen für IFB und Antworten. Die Client-Oberfläche sollte aktive
   Interrupt-Quelle, letzten Anrufer, Antwortziel und Bestätigung von Rufen auf
   kleinen Bildschirmen und hardwaregestützten Clients deutlich sichtbar machen.

## English

This document is the workflow design output for GOU-69. It turns the current
GreenLine routing primitives into practical event templates for presenters/reporters,
referees, director, producer, PA, and program audio.

### Current Primitives

The design uses these server-owned primitives:

- `listen`: channels a client hears.
- `tx`: regular/default talk channels.
- `talk_mode`: `muted`, `ptt`, or `open` for the regular mic route.
- `buttons`: server-configured dedicated actions. Important actions here are
  `transmit`, `alert`, `set_talk_mode`, `route_edit`, and `apply_preset`.
- `ifb`: listener-side program ducking with `{enabled, program, interrupt,
  duck_gain}`.
- `priority_channels`: source-side channel-scoped priority ducking.
- `emergency`: source-side all-call or selected-group override.
- `direct call`: instant user-targeted audio, with optional recipient ducking.
- `alerts`: visible call alerts to a user or live listeners of a channel.
- `lockout`: admin-owned permission policy for local client controls.
- `stereo`: listener-side pan controls for supported receive codecs.
- `bridge` role: software client for program input, PA output, vMix, or virtual
  audio cable workflows.

The rule of thumb is: use channels for groups and repeatable workflows, use
direct calls for one-to-one interrupts or replies, and use emergency only for
show-critical override.

### Recommended Channel Plan

These IDs are examples. The important part is to keep channel meaning stable
across presets and templates.

| Channel | Name | Purpose |
| --- | --- | --- |
| `0` | open | Default open intercom channel for newly enrolled operators. Once deleted it stays deleted, and new devices start without channels. |
| `1` | Program | Clean program audio feed into presenter/reporter IFB. Usually from a bridge input. |
| `2` | Production PL | Director, producer, technical crew. |
| `3` | Referee PL | Referee team regular GreenLine talkback. |
| `4` | Director IFB | Director interrupt to presenters/reporters/referees. |
| `5` | Producer Cue | Producer-only cueing to presenters/reporters or floor. |
| `6` | PA | Route to PA bridge output. Treat as dangerous and lock down. |
| `7` | Utility | Spare channel for venue, medic, replay, or floor manager. |

Emergency is intentionally not part of the default channel plan. GreenLine
has a native emergency override path that bypasses normal listen membership, so
emergency should not be modeled as just another operator channel by default.

Channel `1` should be a clean program feed. If the director microphone is mixed
into program before it enters GreenLine, program-minus-director cannot be
guaranteed inside GreenLine. Feed a clean program source whenever possible.

### Role Templates

#### Director

Purpose: controls show communication, interrupts presenters/reporters, can reach PA only when
explicitly configured.

Recommended config:

- `listen`: `[1, 2, 3, 5]`
- `tx`: `[2]`
- `talk_mode`: `ptt`
- `priority_channels`: `[2, 4]`
- `buttons`:
  - `talent`: momentary transmit to channel `4`, `duck=true`
  - `producer`: momentary transmit to channel `5`
  - `pa`: guarded/latching transmit to channel `6`
  - `reply`: direct reply to last caller once the client UI exposes this cleanly
- `vol`: program low enough to avoid masking GreenLine talkback, for example
  `{"1":0.55,"2":1.0,"3":0.8,"5":0.8}`
- `lockout`: allow local volumes, lock routing, IFB, buttons, codec, and PA
  route controls during a show.

#### Producer

Purpose: manages cueing and production coordination without always interrupting
presenters/reporters.

Recommended config:

- `listen`: `[1, 2, 5]`
- `tx`: `[2]`
- `talk_mode`: `ptt`
- `buttons`:
  - `cue`: momentary transmit to channel `5`, `duck=true`
  - `director`: direct transmit to director user, `duck=false`
  - `alert-talent`: send alert to presenter/reporter channel or selected presenter/reporter users
- `vol`: `{"1":0.5,"2":1.0,"5":0.9}`

Producer cueing should not share the director IFB channel unless both roles
must have identical interrupt behavior. Keep producer cueing separate so presenters/reporters
can see and hear whether the interrupt is from director or producer.

#### Presenter/Reporter

Purpose: listen to program and receive interruption. Usually listen-only.

Recommended config:

- `listen`: `[1, 4, 5]`
- `tx`: `[]`
- `talk_mode`: `muted`
- `ifb`: `{"enabled":true,"program":[1],"interrupt":[4,5],"duck_gain":0.125}`
- `buttons`:
  - optional `reply`: momentary direct transmit to last caller or director
  - optional `ack`: acknowledge visible alert
- `stereo`: optional. Put program left and interrupts right for operators who
  prefer spatial separation: `{"enabled":true,"channel_pan":{"1":-0.6,"4":0.7,"5":0.7}}`
- `lockout`: allow local volume only. Lock channels, talk mode, buttons, IFB,
  codec, priority, and local API unless the presenter/reporter device is supervised.

Presenter/reporter listen-only should be a real server config, not a UI convention. Empty
`tx` plus `talk_mode=muted` prevents accidental regular transmit, while a
dedicated server-owned reply button can still bypass mute if intentionally
configured.

#### Referee

Purpose: regular referee team talk, plus controlled paths to director and PA.

Recommended config:

- `listen`: `[3, 4]`
- `tx`: `[3]`
- `talk_mode`: `ptt`
- `buttons`:
  - `director`: momentary direct transmit to director user or channel `4`
  - `pa`: momentary transmit to channel `6`, usually with hardware guard
  - `alert-director`: send visual alert to director
- `ifb`: optional. Use `{"enabled":true,"program":[3],"interrupt":[4],"duck_gain":0.2}`
  if director should duck referee chatter.
- `lockout`: lock routes and buttons. Allow local speaker volume.

For on-ice or field use, use dedicated buttons for alternate routes. The
regular PTT should remain referee-team only so muscle memory is predictable.

#### Program Bridge Input

Purpose: inject clean program audio into GreenLine.

Recommended config:

- client role: `bridge`
- bridge mode: `input`
- `listen`: `[]`
- `tx`: `[1]`
- `talk_mode`: `open`
- codec: `pcm48` on LAN or Opus high profile if bandwidth requires it
- processing: conservative normalization only, no aggressive voice cleanup
- `lockout`: admin-owned

Program input should not use a microphone profile. Treat it like production
audio: stable level, low noise floor, and no voice-isolation processing unless
the source really needs it.

For a vMix or venue audio machine with several feeds, use `bridge-app` instead
of starting separate bridge terminals. Create one `input` route for program and
separate `output` routes for PA, production monitor, recorder, or stream feeds.

#### PA Bridge Output

Purpose: route selected GreenLine audio to a physical PA, vMix input, virtual
audio cable, or venue mixer.

Recommended config:

- client role: `bridge`
- bridge mode: `output`
- `listen`: `[6]`
- `tx`: `[]`
- `talk_mode`: `muted`
- codec: `pcm48`
- `lockout`: fully admin-owned

PA should be a dedicated channel with explicit buttons. Do not put PA in normal
production listen/TX routes. Add strong admin warnings when a non-bridge client
has regular TX to PA or `talk_mode=open` with PA in `tx`.

### Workflow Patterns

#### Director Interrupt

Use listener-side IFB for normal director-to-presenter/reporter interrupt:

- Presenter/reporter `ifb.program`: `[1]`
- Presenter/reporter `ifb.interrupt`: `[4]`
- Director button `talent`: transmit to channel `4`, `duck=true`

This keeps clients thin: the server detects active interrupt audio and ducks
only program channels for that listener. It also works for multiple presenter/reporter
devices at once.

Use direct call with `duck=true` only when the director wants to interrupt one
person without reaching every listener on the director IFB channel.

#### Exclusive Button: Open TX To Cameras/Floor, Button To Presenter

Typical director setup: cameras and floor manager hear the director
permanently, the presenter only on a button press, and then *without* the
cameras listening in.

- Director regular `tx`: cameras/floor channel, `talk_mode`: `open`
- Director button `moderator`: transmit to the presenter/reporter IFB
  channel, `exclusive: true`

While an exclusive button is held, the regular route and all non-exclusive
buttons stop transmitting. Several exclusive buttons held at once combine.
Direct calls and the reply button are not affected. On release, the open TX
route is back immediately. In the admin UI this is the "Exclusive" checkbox
in the button editor.

```json
{"id":"moderator","label":"Moderator","mode":"momentary","exclusive":true,
 "actions":[{"type":"transmit","channels":[4],"users":[],"duck":true}]}
```

#### Producer-Only Cueing

Give producer cueing its own interrupt channel:

- Presenter/reporter `ifb.interrupt`: `[4, 5]`
- Producer button `cue`: transmit to channel `5`
- Director button `talent`: transmit to channel `4`

Both channels can duck program, but they remain visible and separately
controllable in the admin UI.

#### Program-Minus-Director

The reliable implementation is source hygiene:

- Program bridge sends clean program to channel `1`.
- Director talks on channel `4`, not into the program bridge input.
- Presenter/reporter listens to channel `1` as program and channel `4` as interrupt.

If program audio already contains director talk before it reaches the server,
GreenLine cannot remove it without a later source-separation feature.

#### Reply-To-Director

Use direct call history for one-to-one reply:

- Director direct-calls the presenter/reporter with `duck=true`.
- Presenter/reporter client records last caller in state.
- Presenter/reporter reply button transmits direct to the last caller.

For hardware clients with limited displays, the reply button should be
server-owned and exposed as a dedicated button action. The client should show
the last caller name when it can, but the server should remain authoritative.

#### Presenter/Reporter Listen-Only

Use all of these together:

- `tx`: `[]`
- `talk_mode`: `muted`
- `lockout.allow_talk_mode`: `false`
- `lockout.allow_channels`: `false`
- `lockout.allow_buttons`: `false`
- optional server-owned `reply` button if talkback is allowed

This prevents accidental mic routing while preserving admin-controlled
exceptions.

#### Referee To PA

Use a dedicated button, never regular TX:

- Referee regular `tx`: `[3]`
- Referee `pa` button: transmit to channel `6`
- PA bridge `listen`: `[6]`
- Add route validation warning when channel `6` appears in a normal `tx` list.

Momentary mode is recommended. Latching PA should require a guarded physical
control or an admin confirmation in the UI.

#### Emergency Override

Use native emergency override for show-critical messaging:

- target all clients or selected channel groups
- set `mute_others=true` when intelligibility matters more than preserving
  program audio
- otherwise use a low `duck_gain`, for example `0.10`
- show source identity and active emergency state on all clients

Do not model emergency as just another loud channel. Emergency should bypass
normal listen membership and be visibly distinct.

### Recommended Preset

The following preset is a starting point for a small show with director,
producer, one presenter/reporter, two referees, one program bridge, and one PA bridge.
Replace user IDs with the deployed aliases.

```json
{
  "id": "small-show-ifb",
  "name": "Small Show IFB",
  "clients": [
    {
      "user_id": 1,
      "name": "Director",
      "listen": [1, 2, 3, 5],
      "tx": [2],
      "vol": {"1":0.55,"2":1.0,"3":0.8,"5":0.8},
      "codec": "pcm48",
      "talk_mode": "ptt",
      "priority_channels": [2, 4],
      "buttons": [
        {"id":"talent","label":"Presenter","mode":"momentary","actions":[{"type":"transmit","channels":[4],"users":[],"duck":true}]},
        {"id":"producer","label":"Producer","mode":"momentary","actions":[{"type":"transmit","channels":[5],"users":[],"duck":false}]},
        {"id":"pa","label":"PA","mode":"momentary","actions":[{"type":"transmit","channels":[6],"users":[],"duck":false}]}
      ]
    },
    {
      "user_id": 2,
      "name": "Producer",
      "listen": [1, 2, 5],
      "tx": [2],
      "vol": {"1":0.5,"2":1.0,"5":0.9},
      "codec": "pcm48",
      "talk_mode": "ptt",
      "buttons": [
        {"id":"cue","label":"Cue","mode":"momentary","actions":[{"type":"transmit","channels":[5],"users":[],"duck":true}]}
      ]
    },
    {
      "user_id": 10,
      "name": "Presenter",
      "listen": [1, 4, 5],
      "tx": [],
      "vol": {"1":1.0,"4":1.0,"5":0.9},
      "codec": "pcm48",
      "talk_mode": "muted",
      "ifb": {"enabled":true,"program":[1],"interrupt":[4,5],"duck_gain":0.125},
      "stereo": {"enabled":true,"channel_pan":{"1":-0.6,"4":0.7,"5":0.7}},
      "lockout": {
        "allow_channels": false,
        "allow_volumes": true,
        "allow_codec": false,
        "allow_talk_mode": false,
        "allow_priority": false,
        "allow_buttons": false,
        "allow_ifb": false,
        "allow_device_selection": true,
        "allow_local_api": false
      }
    },
    {
      "user_id": 20,
      "name": "Ref 1",
      "listen": [3, 4],
      "tx": [3],
      "codec": "pcm48",
      "talk_mode": "ptt",
      "buttons": [
        {"id":"director","label":"Director","mode":"momentary","actions":[{"type":"transmit","channels":[],"users":[1],"duck":false}]},
        {"id":"pa","label":"PA","mode":"momentary","actions":[{"type":"transmit","channels":[6],"users":[],"duck":false}]}
      ]
    },
    {
      "user_id": 21,
      "name": "Ref 2",
      "listen": [3, 4],
      "tx": [3],
      "codec": "pcm48",
      "talk_mode": "ptt"
    },
    {
      "user_id": 90,
      "name": "Program Bridge",
      "role": "bridge",
      "listen": [],
      "tx": [1],
      "codec": "pcm48",
      "talk_mode": "open"
    },
    {
      "user_id": 91,
      "name": "PA Bridge",
      "role": "bridge",
      "listen": [6],
      "tx": [],
      "codec": "pcm48",
      "talk_mode": "muted"
    }
  ]
}
```

### Recommended Templates

Template IDs should describe role, not a specific person:

- `director-show-control`
- `producer-cue`
- `talent-ifb-listen-only`
- `referee-field`
- `program-bridge-input`
- `pa-bridge-output`

Apply templates to enrolled devices first, then apply a preset to set show-wide
channel and button assignments.

### Admin UI Requirements

These UI surfaces are needed for the workflows to be operational:

- Presets/templates page: role-oriented templates with preview before apply.
- Client editor: IFB program/interrupt controls, buttons, lockout, stereo, and
  bridge role must stay structured fields, not raw JSON.
- Routing page: show regular TX separately from listen, and flag PA/emergency
  routes when configured as normal TX.
- Dashboard: show IFB active state, active direct calls, emergency source, and
  bridge input/output status.
- Client UI: show current channel roster, active interrupt source, visible
  alerts, and last caller/reply state where supported.

### Gaps And Follow-Ups

Already covered or mostly covered:

- Direct calls and reply routing: GOU-65.
- Alerts and advanced button actions: GOU-66/GOU-67.
- Emergency override: implemented in the server/admin model.
- Broadcast bridge and program/PA audio: GOU-62.
- Cross-platform multi-route bridge app: GOU-62.
- Preset/template UX polish: GOU-77.

Follow-up implementation gaps:

1. Seeded workflow presets/templates. The admin should ship with optional
   built-in templates for director, producer, presenter/reporter IFB, referee, program
   bridge, and PA bridge instead of requiring operators to recreate this design
   by hand.
2. Routing validation warnings. The server/admin state should warn when common
   workflow mistakes are detected, such as PA in regular TX, presenter/reporter IFB enabled
   with no program channel, interrupt channels not in listen, program bridge not
   using open talk mode, or a listen-only presenter/reporter device left locally editable.
3. IFB/reply operator affordances. The client UI should make active interrupt
   source, last caller, reply target, and alert acknowledgement obvious on small
   screens and hardware-backed clients.
