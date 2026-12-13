# Erweitertes Routing und Überarbeitung der Oberfläche

**Deutsch** | [English](advanced-routing-ui.md)

GOU-60 erweitert das Routing über die reine Kanalzugehörigkeit hinaus. Der
Server bleibt dabei die einzige Instanz, die über Mischungen entscheidet.

## Aktuelle Entscheidung für V1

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

## Richtung der Admin-Oberfläche

Die Admin-Oberfläche teilt die erweiterten Bedienelemente jetzt in klarere
Bereiche auf:

- Dashboard: online/offline, Pegel, Warnungen, Zustand der Warteschlangen,
  Limiter, Tasten.
- Client-Editor (Modal): Soll-Konfiguration eines Clients mit strukturierten
  Bedienelementen für Codec, Sprechmodus, Priorität, Routing, Tasten, IFB und
  Sprecher-Verstärkungen.
- Mix-Matrix: Clients als Zeilen, Kanäle als Spalten, für Hören, reguläres
  Sprechen/TX und Hörer-Verstärkung pro Kanal. Von dieser Karte aus öffnet
  sich auch die Kanalverwaltung.
- Verstärkung pro Sprecher: Hörer als Zeilen, Sprecher als Spalten.
- Kanalverwaltung (Modal): numerische IDs und lesbare Bezeichnungen.

Die Aktualisierungsschleife des Admins darf den Client-Editor nicht neu laden,
außer der Bediener klickt eine Zeile an. Live-Pegel dürfen laufende Eingaben
niemals löschen.

## Richtung der Client-Oberfläche

Die lokale Client-Oberfläche bleibt eine schlanke Bedienoberfläche. Sie kann
die komplette Konfiguration über den Server einreichen, einschließlich
`talker_vol`. Das Live-Audioverhalten ändert sich aber erst, wenn der Server
das maßgebliche `config_update` zurückschickt.

Die Client-Oberfläche soll sich an den Aufgaben im Einsatz orientieren:

- Status und Diagnose
- Stumm/Sprechen/Umschalten
- dedizierte Tasten
- Routing- und Mix-Bedienung
- lokale Mikrofon-/Lautsprecher-Verstärkung
- IFB-Zustand

Aktuelle Screenshots der Client-Oberfläche werden in
[Screenshots der Client-Oberfläche](client-ui-screenshots.de.md) gepflegt.

## Nächste Schritte beim Routing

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
