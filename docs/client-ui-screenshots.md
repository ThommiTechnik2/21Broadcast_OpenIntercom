# Screenshots der Client-Oberfläche / Client UI Screenshots

[Deutsch](#deutsch) | [English](#english)

## Deutsch

Diese Screenshots werden aus den eingecheckten UI-Assets erzeugt mit:

```sh
node tools/generate-client-ui-screenshots.mjs
```

Der Generator verwendet feste Beispielzustände für Client und Server. So lassen
sich die Screenshots prüfen, ohne einen laufenden Intercom-Server zu starten.
Die PNG-Dateien liegen unter `docs/assets/client-ui/`.

### Mobile-Einrichtung

Die Tauri-Oberfläche für iOS/Android startet mit der Einrichtungsseite. Im
Normalfall geben Bediener einen Server-Host ein oder wählen einen gespeicherten
bzw. im LAN gefundenen Server. Die festen Ports bleiben verborgen, solange die
erweiterten Endpunkte nicht aktiviert sind.

![Mobile-Einrichtung](assets/client-ui/mobile-setup.png)

### Tauri-Bedienkonsole

Paketierte Tauri-Clients nutzen die gemeinsame Bedienkonsole über Tauri-IPC.
Die Hauptansicht zeigt aktive Meldungen, IFB/Rufe, die Kanal-Tasten,
Server-Tasten und Stummschaltung. Bedienung siehe
[Bedienung](operation.md#deutsch).

![Tauri-Bedienkonsole](assets/client-ui/tauri-operator-console.png)

### Einstellungen der nativen App

Das Einstellungsfenster der nativen Desktop-App ist auf den Start ausgerichtet.
Sichtbar bleiben einfacher Server-Host, Benutzer, Routing, Tastenanzahl und
angekündigte Tasten. Eigene Endpunkt-URLs und tiefere Audio-Optionen liegen in
erweiterten Bereichen.

![Einstellungen der nativen App](assets/client-ui/native-settings.png)

### Lokale Desktop-Oberfläche

Die lokale HTTP-Oberfläche des Desktop-Clients liefert dieselbe Bedienkonsole
über die lokale API aus. Der Transportweg unterscheidet sich von der
paketierten Tauri-App, das Bedienlayout bleibt aber gleich.

Im Beispiel ist der AL angemeldet:

- **Kameras** (gelber Rahmen): Kamera 1 spricht auf der Konferenz.
- **Regie** (rot): Der AL spricht zur Regie, die Taste ist gerastet.
- **Bildtechnik** (gelbe Fläche): Die Bildtechnik ruft den AL. Taste halten =
  antworten.
- **Kamera 1** („nur Rufe“): Der Kanal wird nicht mitgehört, Rufe von Kamera 1
  kommen trotzdem an.
- **Programm** (gestrichelt): Kanal nur zum Hören, auf −8 dB gestellt.

![Desktop-Bedienkonsole](assets/client-ui/desktop-operator-console.png)

### Pi-Browseroberfläche

Auch die Browseroberfläche des Pi liefert die gemeinsame Bedienkonsole aus.
Live-Bedienelemente, die es nur am Desktop gibt, werden ausgeblendet oder
deaktiviert. Sprechen, Stummschaltung, Kanäle und Server-Tasten bleiben
einheitlich.

![Pi-Bedienkonsole](assets/client-ui/pi-operator-console.png)

### Bridge-App

Die Bridge-App ist keine Push-to-Talk-Oberfläche. Sie startet mehrere Routen
für Programmeingänge, PA-Ausgänge, Recorder-Zuspielungen und andere
Audio-Bridge-Routen der Produktion.

![Bridge-App](assets/client-ui/bridge-app.png)

## English

These screenshots are generated from the checked-in UI assets with:

```sh
node tools/generate-client-ui-screenshots.mjs
```

The generator uses deterministic sample client/server state so the screenshots
can be reviewed without starting a live intercom server. The PNGs live under
`docs/assets/client-ui/`.

### Mobile Setup

The iOS/Android Tauri shell starts on the mobile setup page. Normal operators
enter one server host, choose a saved/discovered LAN server, and leave fixed
ports hidden unless advanced endpoints are enabled.

![Mobile setup](assets/client-ui/mobile-setup.png)

### Tauri Operator Console

Packaged Tauri clients use the shared operator console through Tauri IPC. The
main surface shows active alerts, IFB/calls, the channel keys, server buttons, and mute. See [Operation](operation.md#english).

![Tauri operator console](assets/client-ui/tauri-operator-console.png)

### Native App Settings

The native desktop app settings window is startup-oriented. It keeps the simple
server host, user, routing, button count, and advertised button controls visible
while custom endpoint URLs and deeper audio options stay behind advanced
sections.

![Native app settings](assets/client-ui/native-settings.png)

### Desktop Local UI

The desktop local HTTP UI serves the same operator console over the local API.
The transport is different from packaged Tauri, but the operator layout remains
the same.

The user interface is in German. The example shows the station "AL":

- **Kameras** (yellow ring): camera 1 is talking on the conference.
- **Regie** (red): AL is talking to the director, the key is latched.
- **Bildtechnik** (yellow fill): video control is calling AL. Hold the key to
  reply.
- **Kamera 1** ("nur Rufe", calls only): the channel is not monitored, but calls
  from camera 1 still arrive.
- **Programm** (dashed): a listen-only channel, set to −8 dB.

![Desktop operator console](assets/client-ui/desktop-operator-console.png)

### Pi Browser UI

The Pi browser UI also serves the shared operator console. Unsupported live
desktop-only controls are hidden or disabled while talk, mute, channel, and
server-button controls remain consistent.

![Pi operator console](assets/client-ui/pi-operator-console.png)

### Bridge App

The bridge app is not a push-to-talk surface. It is the multi-route launcher for
program inputs, PA outputs, recorder feeds, and other production audio bridge
routes.

![Bridge app](assets/client-ui/bridge-app.png)
