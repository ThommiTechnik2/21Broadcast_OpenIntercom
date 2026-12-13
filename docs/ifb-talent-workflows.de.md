# Workflow-Design für IFB von Moderatoren und Reportern

**Deutsch** | [English](ifb-talent-workflows.md)

Dieses Dokument ist das Ergebnis des Workflow-Designs für GOU-69. Es macht aus
den aktuellen Routing-Bausteinen von GreenLine praktische Vorlagen für
Veranstaltungen: für Moderatoren/Reporter, Schiedsrichter, Regie, Produktion, PA und
Programmton.

## Aktuelle Bausteine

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

## Empfohlener Kanalplan

Diese IDs sind Beispiele. Wichtig ist, dass die Bedeutung eines Kanals über
Presets und Vorlagen hinweg gleich bleibt.

| Kanal | Name | Zweck |
| --- | --- | --- |
| `0` | open | Offener Standard-Intercomkanal für neu angemeldete Bediener. |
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

## Rollen-Vorlagen

### Regie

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

### Produktion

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

### Moderatoren/Reporter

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

### Schiedsrichter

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

### Programm-Bridge-Eingang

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

### PA-Bridge-Ausgang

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

## Workflow-Muster

### Unterbrechung durch die Regie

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

### Ansagen nur von der Produktion

Den Produktionsansagen einen eigenen Interrupt-Kanal geben:

- Moderatoren/Reporter `ifb.interrupt`: `[4, 5]`
- Produktions-Taste `cue`: Senden auf Kanal `5`
- Regie-Taste `talent`: Senden auf Kanal `4`

Beide Kanäle können das Programm absenken, bleiben aber in der
Admin-Oberfläche sichtbar und getrennt steuerbar.

### Programm minus Regie

Die zuverlässige Umsetzung ist saubere Quellenhygiene:

- Die Programm-Bridge sendet sauberes Programm auf Kanal `1`.
- Die Regie spricht auf Kanal `4`, nicht in den Eingang der Programm-Bridge.
- Moderatoren/Reporter hören Kanal `1` als Programm und Kanal `4` als Interrupt.

Enthält der Programmton schon Regie-Ansagen, bevor er den Server erreicht, kann
GreenLine sie ohne eine spätere Funktion zur Quellentrennung nicht entfernen.

### Antwort an die Regie

Für Antworten unter vier Augen den Verlauf der Direktrufe nutzen:

- Die Regie ruft den Moderator/Reporter direkt mit `duck=true`.
- Der Moderatoren-/Reporter-Client merkt sich den letzten Anrufer im Zustand.
- Die Antworttaste des Moderators/Reporters sendet direkt an den letzten Anrufer.

Bei Hardware-Clients mit kleinem Display sollte die Antworttaste vom Server
verwaltet und als dedizierte Tastenaktion angeboten werden. Der Client sollte
den Namen des letzten Anrufers anzeigen, wenn er kann, maßgeblich bleibt aber
der Server.

### Moderatoren/Reporter nur hörend

All das zusammen verwenden:

- `tx`: `[]`
- `talk_mode`: `muted`
- `lockout.allow_talk_mode`: `false`
- `lockout.allow_channels`: `false`
- `lockout.allow_buttons`: `false`
- optional eine vom Server verwaltete Taste `reply`, wenn Talkback erlaubt ist

Das verhindert versehentliches Mikrofon-Routing und lässt trotzdem vom Admin
gesteuerte Ausnahmen zu.

### Schiedsrichter an die PA

Eine dedizierte Taste verwenden, niemals reguläres TX:

- Reguläres `tx` der Schiedsrichter: `[3]`
- Schiedsrichter-Taste `pa`: Senden auf Kanal `6`
- PA-Bridge `listen`: `[6]`
- Eine Routing-Warnung ausgeben, wenn Kanal `6` in einer normalen `tx`-Liste
  auftaucht.

Tastender Modus wird empfohlen. Eine rastende PA sollte ein mechanisch
geschütztes Bedienelement oder eine Bestätigung durch den Admin in der
Oberfläche erfordern.

### Notfall-Override

Für sendekritische Durchsagen den eingebauten Notfall-Override nutzen:

- an alle Clients oder an ausgewählte Kanalgruppen
- `mute_others=true` setzen, wenn Verständlichkeit wichtiger ist als der
  Erhalt des Programmtons
- sonst einen niedrigen `duck_gain` verwenden, zum Beispiel `0.10`
- Quelle und aktiven Notfallzustand auf allen Clients anzeigen

Notfall nicht als einfach nur lauteren Kanal abbilden. Notfall sollte die
normale Hörzugehörigkeit umgehen und sichtbar anders aussehen.

## Empfohlenes Preset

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

## Empfohlene Vorlagen

Vorlagen-IDs sollten die Rolle beschreiben, nicht eine bestimmte Person:

- `director-show-control`
- `producer-cue`
- `talent-ifb-listen-only`
- `referee-field`
- `program-bridge-input`
- `pa-bridge-output`

Zuerst Vorlagen auf die angemeldeten Geräte anwenden, danach ein Preset, das
die Kanal- und Tastenbelegung für die ganze Sendung setzt.

## Anforderungen an die Admin-Oberfläche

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

## Lücken und Folgearbeiten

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
