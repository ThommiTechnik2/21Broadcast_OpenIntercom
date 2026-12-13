# GreenLine: Ablaufplan für Feldtests

**Deutsch** | [English](field-testing.md)

Dieser Ablaufplan sorgt dafür, dass Feldtests wiederholbar bleiben. Der
Prototyp gilt erst als einsatzbereit, wenn die Messtabelle am Ende echte Werte
für die Zielhardware und das Netzwerk vor Ort enthält.

## Start auf dem Labortisch

1. Den Server in einem geteilten LAN mit expliziten Binds und
   Authentifizierung starten:

   ```sh
   INTERCOM_ADMIN_TOKEN=change-me cargo run -p server -- --admin-token change-me
   ```

2. Die Admin-Oberfläche unter `http://127.0.0.1:40002/admin/` oder unter der
   LAN-Adresse des Servers öffnen. Basic-Auth mit beliebigem Benutzernamen und
   dem Admin-Token als Passwort verwenden.
3. Clients vorkonfigurieren, bevor die Geräte ausgegeben werden:
   - Schiedsrichter: hören Produktions-/Schiri-Kanäle, Standard-TX an die Schiris
   - Regie: hört Schiris/Programm, TX auf Regie/IFB-Interrupt
   - PA-Bridge: nur Empfang, außer sie wird bewusst aufgetastet
4. Desktop-/Pi-Clients mit eindeutigen Benutzer-IDs und angekündigten Tasten
   starten. Auf einem vMix- oder Hallen-Audio-PC für mehrere
   Produktionsrouten besser die Bridge-App verwenden:

   ```sh
   cargo run -p bridge-app -- --server 192.0.2.10:40000 --control ws://192.0.2.10:40001
   ```

   Lege getrennte Routen für Programmeingang, PA-Ausgang,
   Recorder-Zuspielung und lokale Abhöre an, statt mehrere Terminalfenster
   von Hand zu starten.
5. Prüfen, dass das Admin-Dashboard Folgendes zeigt:
   - alle erwarteten Clients online
   - erwarteter Codec pro Client
   - Eingangspegel bewegen sich nur, wenn jemand spricht
   - Ausgangspegel bewegen sich bei hörenden Clients
   - keine Warnungen zu Dekodierfehlern, fehlerhaften Paketen oder
     verworfenen Quellen

## Paketverlust und Jitter

Beide Clients über den UDP-Störungs-Proxy laufen lassen:

```sh
cargo run -p server
cargo run -p netem -- --listen 127.0.0.1:41000 --server 127.0.0.1:40000 --drop-percent 2 --delay-ms 20 --jitter-ms 20
cargo run -p desktop -- --user-id 1 --server 127.0.0.1:41000 --codec pcm48
cargo run -p desktop -- --user-id 2 --server 127.0.0.1:41000 --codec pcm48
```

`netem` stört in beide Richtungen und gibt standardmäßig alle 5 Sekunden
Paketzähler aus. `--delay-ms 20 --jitter-ms 20` bedeutet: Die Verzögerung pro
Paket schwankt um 20 ms und wird bei null begrenzt. Das bildet näherungsweise
den üblichen Testfall „20 ms ± 20 ms“ vor Ort nach. Mit
`--stats-interval-ms 0` werden die Logs ruhiger.

Testmatrix:

| Szenario | Verlust | Jitter | Codec | Jitter-Buffer | Bestanden, wenn |
| --- | ---: | ---: | --- | ---: | --- |
| sauberes LAN als Referenz | 0 % | 0 ms | pcm48 | 20 ms | keine Underruns, saubere Sprache |
| normales WLAN | 1 % | 10 ms | opus | 40 ms | verständliche Sprache, keine hängenden Routen |
| schlechtes WLAN | 3 % | 20 ms | opus | 60 ms | Anweisungen brauchbar, keine Abstürze |
| Debug-Fallback | 2 % | 20 ms | pcm16 | 60 ms | geringere Qualität akzeptiert, stabiles Routing |
| Stresstest | 5 % | 30 ms | opus | 80 ms | eingeschränkt, erholt sich nach Ende der Störung |

Während jedes Szenarios diesen Befehl in einem zweiten Terminal laufen lassen:

```sh
cargo run -p admin -- field-report --min-sessions 2 --max-queue-depth 3 --max-age-ms 1500 --require-audio
```

Mit `--json` lässt sich die Ausgabe ins Messprotokoll speichern. Der Befehl
endet mit einem Fehlercode, wenn der Server zu wenige Sessions hat, bei
gesetztem `--require-audio` kein Audio empfangen hat, veraltete Sessions hat
oder eine Quell-Warteschlange einer Session über den Schwellwert wächst.
Warnungen weisen auf Dekodierfehler, verworfene Pakete und Limiter-Aktivität
hin.

## Latenzmessung

Einen Klick oder ein Händeklatschen nahe am Mikrofon des Senders erzeugen und
Sender- und Empfängeraudio mit einem zweiten Gerät aufnehmen. Den Versatz in
der Wellenform messen.

Festhalten:

| Codec | Jitter-Buffer | Netzwerk | Latenz (eine Richtung) | Notizen |
| --- | ---: | --- | ---: | --- |
| pcm48 | 20 ms | sauberes LAN | offen | |
| pcm16 | 40 ms | WLAN vor Ort | offen | |
| opus | 40 ms | WLAN vor Ort | offen | |
| opus | 60 ms | Roaming/Lauftest | offen | |

Richtwerte:

- Unter 80 ms fühlt sich für GreenLine natürlich an.
- 80–150 ms ist für Produktionsansagen brauchbar.
- Über 150 ms muss untersucht werden, bevor Schiedsrichter oder Moderatoren/Reporter damit
  arbeiten.

Empfohlene Startwerte, bevor echte Messungen vor Ort vorliegen:

| Netzwerk/Einsatz | Codec | Client-Jitter | Hinweise |
| --- | --- | ---: | --- |
| kabelgebundenes/lokales LAN als Qualitätsreferenz | pcm48 | 20 ms | beste Qualität, höchste Bandbreite |
| guter WLAN-Betrieb | opus | 40 ms | bevorzugter Standard, sobald Opus auf dem Gerät stabil ist |
| volles WLAN vor Ort | opus | 60 ms | robuster, etwas mehr Latenz |
| knappe CPU/Debug-Fallback | pcm24 | 60 ms | mittlere Qualität ohne CPU-Last von Opus |
| Kompatibilität als letzter Ausweg | pcm16 | 60–80 ms | PCM mit geringster Bandbreite, hörbar schlechtere Qualität |

## Lauftest

1. Einen Hörer nahe an Server/Access-Point platzieren, einen Sprecher die
   echte Strecke ablaufen lassen.
2. Das Admin-Dashboard im Blick behalten.
3. Die erwarteten Abdeckungsgrenzen, Türen, Banden und Zuschauerbereiche
   ablaufen.
4. Alle 5 Sekunden kurze Sätze sprechen, dabei abwechselnd die reguläre PTT
   und jede dedizierte Taste drücken.
5. Verworfene Pakete, Spitzen in der Warteschlangentiefe, falsch ausgelöste
   Aktiv-Sprecher-Anzeigen und Wiederverbindungen notieren.
6. Nach jeder Strecke einen Gesundheits-Snapshot des Admins speichern:

   ```sh
   cargo run -p admin -- field-report --json --require-audio > field-report-route-a.json
   ```

Bestanden, wenn:

- Die Steuerverbindung sich nach einer WLAN-Unterbrechung automatisch wieder
  aufbaut.
- Dedizierte Tasten nach Trennung/Wiederverbindung nicht aktiv hängen bleiben.
- Opus beim normalen Gehen verständlich bleibt.
- Admin-Warnungen schlechte Verbindungen schnell genug anzeigen, damit ein
  Bediener reagieren kann.

## CPU- und Speicher-Profiling

Desktop/macOS:

```sh
ps -Ao pid,pcpu,pmem,command | rg 'target/debug/(server|desktop|app|pi)'
```

Linux/Pi:

```sh
ps -eo pid,pcpu,pmem,rss,cmd | grep -E 'target/debug/(server|pi|pi-gpio)'
```

Die CPU-Last im eingeschwungenen Zustand festhalten bei:

- einem Sprecher, einem Hörer
- drei gleichzeitigen Sprechern
- Opus auf allen Clients
- PCM48 auf allen Clients
- Abfrage durch das Admin-Dashboard

Pro Durchlauf möglichst getrennt die CPU von Server, Sprecher, Hörer und
Admin-Browser notieren. Ein Prozess, der auf der Zielhardware dauerhaft etwa
einen ganzen Kern auslastet, ist ein Blocker, bevor weitere Benutzer
dazukommen.

## Fehlersuche für Bediener

Leises Audio:

- Mikrofon-/Lautsprecher-Verstärkung in der lokalen Client-Oberfläche prüfen.
- `vol` pro Kanal im Client-Editor und in der Mix-Matrix des Admins prüfen.
- Mit `pcm48` die Codec-Qualität von Routing-/Mischer-Problemen trennen;
  `pcm24` als PCM-Option mittlerer Qualität nutzen, wenn die Bandbreite
  knapper ist.

Blubberndes oder zerhacktes Opus:

- Prüfen, dass Client und Server beide Opus ankündigen bzw. unterstützen.
- Client-`--jitter-ms` auf 60 erhöhen.
- Transportwarnungen im Admin auf Dekodierfehler oder verworfene Pakete in
  der Warteschlange prüfen.
- Zurückfallen auf `pcm48` im LAN, `pcm24` als Mittelweg oder `pcm16` bei
  eingeschränkten Clients.

Hängende Sprechroute:

- Im Admin den Sprechmodus auf `muted` setzen, aktive dedizierte Tasten
  zurücksetzen bzw. umschalten und ein noch aktives, kurzzeitiges reguläres
  Talk freigeben.
- Den Client neu starten, wenn der Prozess für die physischen Tasten
  verdächtig ist.
- Prüfen, dass rastende Pi-GPIO-Tasten nur beim Drücken auslösen.

Probleme mit IFB/Programmton:

- Prüfen, dass beim Moderatoren-/Reporter-Client IFB aktiviert ist.
- Prüfen, dass die Programmkanäle in `ifb.program` stehen.
- Prüfen, dass die Interrupt-Kanäle der Regie in `ifb.interrupt` stehen.
- Bei aktivem Interrupt das IFB-Badge und den Ausgangs-Limiter im Dashboard
  beobachten.

## Checkliste gegen Regressionen

Vor jeder Demo oder jedem Test vor Ort:

- `cargo test --workspace`
- `cargo clippy --workspace --all-targets -- -D warnings`
- Hilfeausgabe des Servers enthält Auth- und Admin-Optionen
- Hilfeausgabe von Desktop, App, Pi und GPIO enthält lokale Auth- und
  Tasten-Optionen
- Admin-Oberfläche lädt und überschreibt keine Eingaben bei der
  Live-Pegelaktualisierung
- zwei Desktop-Clients können über `pcm48` sprechen
- zwei Desktop-Clients können über `opus` sprechen
- der Server-Admin kann Codec, Sprechmodus und Routen eines verbundenen
  Clients ändern
- die lokale Pi-API kann stumm-/lautschalten und eine dedizierte Taste drücken
- der GPIO-Begleiter gibt im Dry-Run die erwarteten Endpunkte aus
- netem mit 2 % Verlust / „20 ms ± 20 ms“ Jitter bleibt brauchbar
- `cargo run -p admin -- field-report --require-audio` besteht, während
  Clients sprechen

## Automatisierte Abdeckung

Die wiederholbaren Teile dieses Ablaufplans sind durch Workspace-Tests
abgedeckt:

- Unit-/Integrationstests in `tools/netem` prüfen
  Verlustwahrscheinlichkeit, feste Verzögerung, symmetrische Jitter-Grenzen,
  Bereichsprüfung der CLI, UDP-Weiterleitung in beide Richtungen und
  Paketzähler.
- Tests in `tools/admin` prüfen das Bestanden/Durchgefallen-Verhalten von
  `field-report` bei gesunden Sessions, fehlendem Audio, veralteten Sessions
  und vollgelaufenen Quell-Warteschlangen.
- `server/tests/control.rs` prüft, dass der Admin-Zustand Live-Pegel für Ein-
  und Ausgang, Limiter-Aktivität und Transportzustand liefert, nachdem echtes
  UDP-Audio gesendet wurde.
- `server/tests/forwarding.rs` prüft Mischer- und Routingverhalten auf
  demselben lokalen UDP-Paketweg, den auch die Feldtests nutzen.

Echte Lauftests, die Beurteilung von Mikrofon- und Lautsprecherqualität,
Access-Point-Roaming und physische Latenzmessungen brauchen weiterhin den
Zielort und die Zielhardware.

## Messprotokoll

| Datum | Ort/Netzwerk | Clients | Codec | Jitter-Buffer | Verlust/Jitter | Latenz | CPU | Field-Report | Ergebnis |
| --- | --- | --- | --- | ---: | --- | ---: | --- | --- | --- |
| offen | offen | offen | offen | offen | offen | offen | offen | offen | offen |
