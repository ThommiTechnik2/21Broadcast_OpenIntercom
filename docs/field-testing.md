# GreenLine: Ablaufplan für Feldtests / GreenLine Field Testing Runbook

[Deutsch](#deutsch) | [English](#english)

## Deutsch

Dieser Ablaufplan sorgt dafür, dass Feldtests wiederholbar bleiben. Der
Prototyp gilt erst als einsatzbereit, wenn die Messtabelle am Ende echte Werte
für die Zielhardware und das Netzwerk vor Ort enthält.

### Start auf dem Labortisch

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

### Paketverlust und Jitter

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

### Latenzmessung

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

### Lauftest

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

### CPU- und Speicher-Profiling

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

### Fehlersuche für Bediener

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

### Checkliste gegen Regressionen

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

### Automatisierte Abdeckung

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

### Messprotokoll

| Datum | Ort/Netzwerk | Clients | Codec | Jitter-Buffer | Verlust/Jitter | Latenz | CPU | Field-Report | Ergebnis |
| --- | --- | --- | --- | ---: | --- | ---: | --- | --- | --- |
| offen | offen | offen | offen | offen | offen | offen | offen | offen | offen |

## English

This runbook keeps field tests repeatable. Do not treat the prototype as
event-ready until the measurement table at the end has real numbers for the
target hardware and venue network.

### Bench Startup

1. Start the server with explicit binds and auth when on a shared LAN:

   ```sh
   INTERCOM_ADMIN_TOKEN=change-me cargo run -p server -- --admin-token change-me
   ```

2. Open the admin UI at `http://127.0.0.1:40002/admin/` or the server LAN
   address. Use Basic auth with any username and the admin token as password.
3. Preconfigure clients before handing out devices:
   - refs: listen production/ref channels, default TX to refs
   - director: listen refs/program, TX director/IFB interrupt
   - PA bridge: receive-only unless intentionally keyed
4. Start desktop/Pi clients with unique user IDs and advertised buttons. On a
   vMix or venue-audio PC, prefer the bridge app for multiple production routes:

   ```sh
   cargo run -p bridge-app -- --server 192.0.2.10:40000 --control ws://192.0.2.10:40001
   ```

   Add separate routes for program input, PA output, recorder feed, and local
   monitor output instead of running several terminal windows by hand.
5. Confirm the admin dashboard shows:
   - all expected clients online
   - expected codec per client
   - input meters move only when someone speaks
   - output meters move on listening clients
   - no decode, malformed packet, or source drop warnings

### Packet Loss And Jitter

Run both clients through the UDP impairment proxy:

```sh
cargo run -p server
cargo run -p netem -- --listen 127.0.0.1:41000 --server 127.0.0.1:40000 --drop-percent 2 --delay-ms 20 --jitter-ms 20
cargo run -p desktop -- --user-id 1 --server 127.0.0.1:41000 --codec pcm48
cargo run -p desktop -- --user-id 2 --server 127.0.0.1:41000 --codec pcm48
```

`netem` applies impairment in both directions and logs packet counters every 5
seconds by default. `--delay-ms 20 --jitter-ms 20` means per-packet delay varies
around 20 ms and is clamped at zero, so it approximates the common `20 ms +/-
20 ms` venue test case. Set `--stats-interval-ms 0` for quieter logs.

Test matrix:

| Scenario | Drop | Jitter | Codec | Jitter Buffer | Pass Criteria |
| --- | ---: | ---: | --- | ---: | --- |
| clean LAN reference | 0% | 0 ms | pcm48 | 20 ms | no underruns, clean speech |
| normal Wi-Fi | 1% | 10 ms | opus | 40 ms | intelligible speech, no stuck routes |
| poor Wi-Fi | 3% | 20 ms | opus | 60 ms | usable commands, no crashes |
| debug fallback | 2% | 20 ms | pcm16 | 60 ms | lower quality accepted, stable routing |
| stress | 5% | 30 ms | opus | 80 ms | degraded but recovers after impairment stops |

During each scenario, keep this command running in another terminal:

```sh
cargo run -p admin -- field-report --min-sessions 2 --max-queue-depth 3 --max-age-ms 1500 --require-audio
```

Use `--json` when saving output into the measurement log. The command exits
non-zero if the server has too few sessions, has not received audio when
`--require-audio` is set, has stale sessions, or any session source queue grows
past the threshold. Warnings call out decode errors, packet drops, and limiter
activity.

### Latency Measurement

Use a click or hand clap near the sender microphone and record sender/receiver
audio with a second device. Measure the waveform offset.

Record:

| Codec | Jitter Buffer | Network | One-Way Latency | Notes |
| --- | ---: | --- | ---: | --- |
| pcm48 | 20 ms | clean LAN | TBD | |
| pcm16 | 40 ms | venue Wi-Fi | TBD | |
| opus | 40 ms | venue Wi-Fi | TBD | |
| opus | 60 ms | roaming/walk test | TBD | |

Target guidance:

- Under 80 ms feels natural for GreenLine.
- 80-150 ms is usable for production cues.
- Over 150 ms needs investigation before referee/presenter/reporter use.

Recommended starting defaults before real venue measurements:

| Network/use case | Codec | Client jitter | Notes |
| --- | --- | ---: | --- |
| wired/local LAN quality reference | pcm48 | 20 ms | best quality, highest bandwidth |
| good Wi-Fi operations | opus | 40 ms | preferred default once Opus is stable on the device |
| busy venue Wi-Fi | opus | 60 ms | more resilient, slightly more latency |
| constrained CPU/debug fallback | pcm24 | 60 ms | middle quality without Opus CPU cost |
| last-resort compatibility | pcm16 | 60-80 ms | lowest bandwidth PCM, lower perceived quality |

### Walking Test

1. Place one listener near the server/AP and one talker walking the real route.
2. Keep the admin dashboard visible.
3. Walk through expected coverage edges, doors, rink boards, and crowd areas.
4. Speak short phrases every 5 seconds while pressing regular PTT and each
   dedicated button.
5. Note packet drops, queue depth spikes, active-talker false triggers, and
   reconnect events.
6. Save an admin health snapshot after each route:

   ```sh
   cargo run -p admin -- field-report --json --require-audio > field-report-route-a.json
   ```

Pass criteria:

- Control reconnects automatically after Wi-Fi interruption.
- Dedicated buttons do not stay active after disconnect/reconnect.
- Opus remains intelligible during normal walking.
- Admin warnings identify bad links quickly enough for an operator to react.

### CPU And Memory Profiling

Desktop/macOS:

```sh
ps -Ao pid,pcpu,pmem,command | rg 'target/debug/(server|desktop|app|pi)'
```

Linux/Pi:

```sh
ps -eo pid,pcpu,pmem,rss,cmd | grep -E 'target/debug/(server|pi|pi-gpio)'
```

Record steady-state CPU with:

- one talker, one listener
- three simultaneous talkers
- Opus on all clients
- PCM48 on all clients
- admin dashboard polling

For each run, record server, talker, listener, and admin browser CPU separately
where possible. Any sustained process above roughly one full core on the target
hardware should be treated as a blocker before adding more users.

### Operator Troubleshooting

Quiet audio:

- Check mic/speaker gain in the client local UI.
- Check per-channel `vol` in the admin client editor and mix matrix.
- Prefer `pcm48` to isolate codec quality from routing/mixer issues; use
  `pcm24` as the middle-quality PCM option when bandwidth is tighter.

Warbly or broken Opus:

- Confirm both client and server advertise/support Opus.
- Increase client `--jitter-ms` to 60.
- Check admin transport warnings for decode errors or queue drops.
- Fall back to `pcm48` on LAN, `pcm24` as a middle tier, or `pcm16` on
  constrained clients.

Stuck talking route:

- In admin, set talk mode to `muted`, clear/toggle active dedicated buttons,
  and release transient regular Talk if it is active.
- Restart the client if the physical button process is suspect.
- Confirm Pi GPIO latching buttons only trigger on press.

IFB/program issues:

- Confirm the presenter/reporter client has IFB enabled.
- Confirm program channels are in `ifb.program`.
- Confirm director interrupt channels are in `ifb.interrupt`.
- Watch the dashboard IFB badge and output limiter while interrupt audio is active.

### Regression Checklist

Before any demo or venue test:

- `cargo test --workspace`
- `cargo clippy --workspace --all-targets -- -D warnings`
- server help output includes auth and admin options
- desktop, app, Pi, and GPIO help output includes local auth/button options
- admin UI loads and does not overwrite edits during live meter refresh
- two desktop clients can talk over `pcm48`
- two desktop clients can talk over `opus`
- server admin can change a connected client's codec/talk mode/routes
- Pi local API can mute/unmute and press a dedicated button
- GPIO companion dry-run emits expected endpoints
- netem 2% loss / `20 ms +/- 20 ms` jitter remains usable
- `cargo run -p admin -- field-report --require-audio` passes while clients are talking

### Automated Coverage

The repeatable parts of this runbook are covered by workspace tests:

- `tools/netem` unit/integration tests validate drop probability, fixed delay,
  symmetric jitter bounds, CLI range validation, bidirectional UDP forwarding,
  and packet counters.
- `tools/admin` tests validate `field-report` pass/fail behavior for healthy
  sessions, missing audio, stale sessions, and backed-up source queues.
- `server/tests/control.rs` validates that admin state exposes live input/output
  meters, limiter activity, and transport health after real UDP audio is sent.
- `server/tests/forwarding.rs` validates mixer/routing behavior under the same
  local UDP packet path used by field tests.

Real walking tests, microphone/speaker quality judgments, AP roaming, and
physical latency measurements still require the target venue and hardware.

### Measurement Log

| Date | Venue/Network | Clients | Codec | Jitter Buffer | Loss/Jitter | Latency | CPU | Field Report | Result |
| --- | --- | --- | --- | ---: | --- | ---: | --- | --- | --- |
| TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD | TBD |
