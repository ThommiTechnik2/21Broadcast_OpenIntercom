# Erweitertes Routing und Überarbeitung der Oberfläche / Advanced Routing And UI Rework

[Deutsch](#deutsch) | [English](#english)

## Deutsch

GOU-60 erweitert das Routing über die reine Kanalzugehörigkeit hinaus. Der
Server bleibt dabei die einzige Instanz, die über Mischungen entscheidet.

### Aktuelle Entscheidung für V1

Direktes Ansprechen einzelner Benutzer wird zurückgestellt. V1 routet Audio
weiterhin über Kanäle. Dedizierte Sprechtasten wirken als benannte, alternative
TX-Routen. So entsteht kein zweites, paralleles Routingmodell, solange IFB,
Prioritäts-Ducking und Mix-Minus noch kanalbasiert sind.

Das erste erweiterte Routing-Element ist die Verstärkung pro Hörer und pro
Sprecher:

```json
{
  "user_id": 20,
  "listen": [1, 2],
  "tx": [1],
  "vol": { "1": 0.8 },
  "talker_vol": { "12": 0.6, "14": 1.2 }
}
```

Für Hörer `20` wird Kanal `1` auf `0.8` abgesenkt, danach Benutzer `12` auf
`0.6` abgesenkt und Benutzer `14` auf `1.2` angehoben. Die Verstärkungen werden
in dieser Reihenfolge multipliziert:

1. Hörer-Verstärkung pro Kanal.
2. Hörer-Verstärkung pro Sprecher.
3. Prioritäts-Ducking.
4. IFB-Programm-Ducking.
5. Limiter.

Mix-Minus hat immer Vorrang: Ein Hörer bekommt sein eigenes Mikrofon nie
zurück, auch wenn `talker_vol` seine eigene Benutzer-ID enthält.

### Richtung der Admin-Oberfläche

Die Admin-Oberfläche teilt die erweiterten Bedienelemente jetzt in klarere
Bereiche auf:

- Übersicht: Live-Sprechmatrix (wer spricht wohin, wer hört zu), online/offline,
  Pegel, Warnungen, Zustand der Warteschlangen, Limiter, Tasten.
- Client-Editor: Soll-Konfiguration eines Clients mit strukturierten
  Bedienelementen für Codec, Sprechmodus, Priorität, Routing, eigenen Kanal,
  Kachel-Reihenfolge, Tasten, IFB und Sprecher-Verstärkungen.
- Live-Sprechmatrix (Übersicht und Routing-Seite): Sprechstellen als Zeilen,
  Kanäle als Spalten; zeigt Hören/Sprechen-Rechte, aktives Sprechen,
  Direktrufe und Kanäle ohne Zuhörer.
- Mix-Matrix: Clients als Zeilen, Kanäle als Spalten, für Hören, reguläres
  Sprechen/TX und Hörer-Verstärkung pro Kanal. Von dieser Karte aus öffnet
  sich auch die Kanalverwaltung.
- Verstärkung pro Sprecher: Hörer als Zeilen, Sprecher als Spalten.
- Kanalverwaltung (Modal): numerische IDs und lesbare Bezeichnungen.

Die Aktualisierungsschleife des Admins darf den Client-Editor nicht neu laden,
außer der Bediener klickt eine Zeile an. Live-Pegel dürfen laufende Eingaben
niemals löschen.

### Richtung der Client-Oberfläche

Die lokale Client-Oberfläche bleibt eine schlanke Bedienoberfläche. Sie kann
die komplette Konfiguration über den Server einreichen, einschließlich
`talker_vol`. Das Live-Audioverhalten ändert sich aber erst, wenn der Server
das maßgebliche `config_update` zurückschickt.

Die Client-Oberfläche soll sich an den Aufgaben im Einsatz orientieren:

- Status und Diagnose
- Sprechen-Kacheln pro Kanal (halten = sprechen, doppeltippen = rastend)
- Hören-Kacheln pro Kanal mit Ruf-Anzeige; eigener Kanal immer gehört
- Ruf auf dem eigenen Kanal: Sprechen-Kachel des Rufers leuchtet, halten =
  antworten
- dedizierte Tasten, Stummschaltung
- lokale Mikrofon-/Lautsprecher-Verstärkung
- IFB-Zustand

Die Bedienung im Detail beschreibt [Bedienung](operation.md#deutsch).

Aktuelle Screenshots der Client-Oberfläche werden in
[Screenshots der Client-Oberfläche](client-ui-screenshots.md#deutsch) gepflegt.

### Nächste Schritte beim Routing

Presets sind vom Server verwaltete Momentaufnahmen der Soll-Konfigurationen
von Clients. Sie werden in der State-Datei des Servers gespeichert (aus
Kompatibilitätsgründen standardmäßig weiterhin `intercom-state.json`),
zusammen mit Kanälen und Clients:

```json
{
  "id": "refs-game",
  "name": "Refs Game",
  "clients": [
    {
      "user_id": 10,
      "name": "Ref 1",
      "listen": [1, 2],
      "tx": [1],
      "vol": { "2": 0.6 },
      "talker_vol": { "12": 0.8 },
      "codec": "pcm48",
      "talk_mode": "open",
      "priority": false
    }
  ]
}
```

Beim Anwenden eines Presets prüft der Server zuerst alle Codec-Einschränkungen
der verbundenen Clients. Ist die Prüfung erfolgreich, aktualisiert der Server
die Soll-Konfigurationen, speichert die State-Datei, wendet die Konfigurationen
auf die Live-Sessions an und schickt `config_update`-Ereignisse.

Preset-API:

- `PUT /admin/api/presets/:preset_id`
- `POST /admin/api/presets/:preset_id`
- `DELETE /admin/api/presets/:preset_id`

Client-Vorlagen liegen auf derselben Seite wie die Presets. Sie sind aber keine
Momentaufnahmen mehrerer Clients, sondern Standardwerte für einen einzelnen
Client ohne Benutzer-ID. Sie werden in `intercom-state.json` unter `templates`
gespeichert:

```json
{
  "id": "referee",
  "name": "Referee",
  "client": {
    "name": "Ref",
    "listen": [1, 2],
    "tx": [1],
    "vol": { "2": 0.6 },
    "talker_vol": { "12": 0.8 },
    "codec": "pcm48",
    "talk_mode": "ptt",
    "priority": false,
    "buttons": [],
    "ifb": { "enabled": false, "program": [], "interrupt": [], "duck_gain": 0.125 },
    "lockout": {
      "allow_channels": true,
      "allow_volumes": true,
      "allow_codec": true,
      "allow_talk_mode": true,
      "allow_priority": true,
      "allow_buttons": true,
      "allow_ifb": true,
      "allow_device_selection": true,
      "allow_local_api": true
    }
  }
}
```

Vorlagen-API:

- `PUT /admin/api/templates/:template_id`
- `POST /admin/api/templates/:template_id/apply` mit `{ "user_id": 12 }`
- `DELETE /admin/api/templates/:template_id`

Das Anwenden einer Vorlage legt die Soll-Konfiguration des Ziel-Clients an
oder ersetzt sie. Ist der Client verbunden, prüft der Server die
Codec-Unterstützung, wendet die Konfiguration auf die Live-Session an und
schickt das übliche `config_update`.

Die Lockout-Richtlinie ist Teil der Soll-Konfiguration und der
Client-Vorlagen. Die Admin-Oberfläche zeigt sie als Schalter „Client darf
ändern“. Nicht angehakte Bedienelemente werden dem Client per `config_update`
mitgeteilt, vom lokalen `/state` zurückgegeben, in der lokalen
Client-Oberfläche ausgegraut und von den lokalen APIs von Desktop und Pi
abgelehnt.

Direktes Ansprechen einzelner Benutzer sollte erst kommen, wenn eines dieser
Modelle gewählt ist:

- Kanal-Aliase wie `user:12`, die zu Kanälen aufgelöst werden, oder
- explizite Direktziel-Felder, die der Mischer separat auflöst.

Die aktuelle Empfehlung ist, mit Kanal-Aliasen zu beginnen. Damit bleibt der
einzige, kanalbasierte Audioweg erhalten, und das Modell passt ganz natürlich
zu Tasten, IFB und PA-Routen.

## English

GOU-60 moves routing beyond channel membership while keeping the server as the
only authority for mix decisions.

### Current V1 Decision

Direct user targeting is deferred. V1 continues to route audio by channels, with
dedicated talk buttons acting as named alternate TX routes. This avoids a second
parallel routing model while IFB, priority ducking, and mix-minus are still
channel-based.

The first advanced routing primitive is per-listener/per-talker gain:

```json
{
  "user_id": 20,
  "listen": [1, 2],
  "tx": [1],
  "vol": { "1": 0.8 },
  "talker_vol": { "12": 0.6, "14": 1.2 }
}
```

For listener `20`, channel `1` is reduced to `0.8`, user `12` is then reduced
to `0.6`, and user `14` is raised to `1.2`. Gains multiply in this order:

1. Per-channel listener gain.
2. Per-talker listener gain.
3. Priority ducking.
4. IFB program ducking.
5. Limiter.

Mix-minus still wins: a listener never receives their own mic back, even if
`talker_vol` contains their own user ID.

### Admin UI Direction

The admin UI now separates the advanced controls into clearer areas:

- Dashboard: live talk matrix (who talks where, who listens), online/offline,
  meters, warnings, queue health, limiter, buttons.
- Client editor: desired config for one client with structured controls for
  codec, talk mode, priority, routing, own channel, tile order, buttons, IFB,
  and talker gains.
- Live talk matrix (dashboard and routing page): station rows by channel
  columns; shows listen/talk rights, active talk, direct calls, and channels
  nobody listens to.
- Mix matrix: client rows by channel columns for listen, regular talk/tx, and
  per-channel listener gain. The card also opens channel management.
- Per-talker gains: listener rows by talker columns.
- Channel management modal: numeric IDs and friendly labels.

The admin refresh loop must not reload the client editor unless the operator
clicks a row. Live meters should never erase in-progress edits.

### Client UI Direction

The local client UI remains a thin operator surface. It can submit full config
through the server, including `talker_vol`, but live audio behavior only changes
after the server returns the authoritative `config_update`.

The client UI should stay organized around field tasks:

- status and diagnostics
- talk tiles per channel (hold to talk, double-tap to latch)
- listen tiles per channel with call indication; own channel always listened
- call on the own channel: the caller's talk tile lights up, hold to reply
- dedicated buttons, mute
- local mic/speaker gain
- IFB state

See [Operation](operation.md#english) for the full operating guide.

Current client UI screenshots are maintained in
[Client UI Screenshots](client-ui-screenshots.md#english).

### Next Routing Steps

Presets are server-owned snapshots of desired client configs. They are stored
in the server state file, which still defaults to `intercom-state.json` for
compatibility, alongside channels and clients:

```json
{
  "id": "refs-game",
  "name": "Refs Game",
  "clients": [
    {
      "user_id": 10,
      "name": "Ref 1",
      "listen": [1, 2],
      "tx": [1],
      "vol": { "2": 0.6 },
      "talker_vol": { "12": 0.8 },
      "codec": "pcm48",
      "talk_mode": "open",
      "priority": false
    }
  ]
}
```

Applying a preset validates all live client codec constraints first. If validation
passes, the server updates desired configs, saves the state file, applies the
configs to live sessions, and pushes `config_update` events.

Preset API:

- `PUT /admin/api/presets/:preset_id`
- `POST /admin/api/presets/:preset_id`
- `DELETE /admin/api/presets/:preset_id`

Client templates live on the same page as presets, but they are user-id-free
defaults for one client instead of multi-client snapshots. They persist in
`intercom-state.json` under `templates`:

```json
{
  "id": "referee",
  "name": "Referee",
  "client": {
    "name": "Ref",
    "listen": [1, 2],
    "tx": [1],
    "vol": { "2": 0.6 },
    "talker_vol": { "12": 0.8 },
    "codec": "pcm48",
    "talk_mode": "ptt",
    "priority": false,
    "buttons": [],
    "ifb": { "enabled": false, "program": [], "interrupt": [], "duck_gain": 0.125 },
    "lockout": {
      "allow_channels": true,
      "allow_volumes": true,
      "allow_codec": true,
      "allow_talk_mode": true,
      "allow_priority": true,
      "allow_buttons": true,
      "allow_ifb": true,
      "allow_device_selection": true,
      "allow_local_api": true
    }
  }
}
```

Template API:

- `PUT /admin/api/templates/:template_id`
- `POST /admin/api/templates/:template_id/apply` with `{ "user_id": 12 }`
- `DELETE /admin/api/templates/:template_id`

Applying a template creates or replaces the target client's desired config. If
the client is connected, the server validates live codec support, applies the
config to the live session, and pushes the normal `config_update`.

Lockout policy is part of both desired client config and client templates. The
admin UI presents these as "client may change" toggles. Unchecked controls are
sent to the client in `config_update`, returned from local `/state`, greyed out
in the local client UI, and rejected by the desktop/Pi local APIs.

Direct user targeting should be added only after choosing one model:

- channel aliases such as `user:12` that compile to channels, or
- explicit direct-target fields that the mixer resolves separately.

The current recommendation is channel aliases first, because it preserves the
single channel-based audio path and works naturally with buttons, IFB, and PA
routes.
