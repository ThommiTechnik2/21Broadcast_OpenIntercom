# Screenshots der Client-Oberfläche

**Deutsch** | [English](client-ui-screenshots.md)

Diese Screenshots werden aus den eingecheckten UI-Assets erzeugt mit:

```sh
node tools/generate-client-ui-screenshots.mjs
```

Der Generator verwendet feste Beispielzustände für Client und Server. So lassen
sich die Screenshots prüfen, ohne einen laufenden Intercom-Server zu starten.
Die PNG-Dateien liegen unter `docs/assets/client-ui/`.

## Mobile-Einrichtung

Die Tauri-Oberfläche für iOS/Android startet mit der Einrichtungsseite. Im
Normalfall geben Bediener einen Server-Host ein oder wählen einen gespeicherten
bzw. im LAN gefundenen Server. Die festen Ports bleiben verborgen, solange die
erweiterten Endpunkte nicht aktiviert sind.

![Mobile-Einrichtung](assets/client-ui/mobile-setup.png)

## Tauri-Bedienkonsole

Paketierte Tauri-Clients nutzen die gemeinsame Bedienkonsole über Tauri-IPC.
Die Hauptansicht hält aktive Alerts, Direktruf-Antwort, Server-Tasten,
Stummschaltung und Sprechtasten im Bedienweg.

![Tauri-Bedienkonsole](assets/client-ui/tauri-operator-console.png)

## Einstellungen der nativen App

Das Einstellungsfenster der nativen Desktop-App ist auf den Start ausgerichtet.
Sichtbar bleiben einfacher Server-Host, Benutzer, Routing, Tastenanzahl und
angekündigte Tasten. Eigene Endpunkt-URLs und tiefere Audio-Optionen liegen in
erweiterten Bereichen.

![Einstellungen der nativen App](assets/client-ui/native-settings.png)

## Lokale Desktop-Oberfläche

Die lokale HTTP-Oberfläche des Desktop-Clients liefert dieselbe Bedienkonsole
über die lokale API aus. Der Transportweg unterscheidet sich von der
paketierten Tauri-App, das Bedienlayout bleibt aber gleich.

![Desktop-Bedienkonsole](assets/client-ui/desktop-operator-console.png)

## Pi-Browseroberfläche

Auch die Browseroberfläche des Pi liefert die gemeinsame Bedienkonsole aus.
Live-Bedienelemente, die es nur am Desktop gibt, werden ausgeblendet oder
deaktiviert. Sprechen, Stummschaltung, Kanäle und Server-Tasten bleiben
einheitlich.

![Pi-Bedienkonsole](assets/client-ui/pi-operator-console.png)

## Bridge-App

Die Bridge-App ist keine Push-to-Talk-Oberfläche. Sie startet mehrere Routen
für Programmeingänge, PA-Ausgänge, Recorder-Zuspielungen und andere
Audio-Bridge-Routen der Produktion.

![Bridge-App](assets/client-ui/bridge-app.png)
