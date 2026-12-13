# Native App

**Deutsch** | [English](native-app.md)

Der native Client ist das Programm `app-native` in `clients/app`. Er nutzt
Tauri 2 für das Betriebssystemfenster, die Tray-/Menü-Integration, das
Einstellungsfenster und die Bundle-Metadaten. Die Audio-/Steuer-Runtime ist
weiterhin die vorhandene Rust-Desktop-Runtime.

## Entwicklung

Zuerst den Server starten:

```sh
cargo run -p server
```

Einen nativen Client starten:

```sh
cargo run -p app --features native --bin app-native -- --user-id 1
```

Das App-Paket nutzt `app-native` als Cargo-`default-run`, weil die Tauri-CLI
zum Paketieren ein Standard-Binary braucht. `cargo run -p app` ohne das
Feature `native` verhält sich weiterhin wie der Browser-App-Host.

Dasselbe App-Paket enthält auch die mobile Tauri-2-Hülle für iOS/Android.
Mobile Builds exportieren einen Tauri-Mobile-Einstiegspunkt aus der
`app`-Bibliothek, zeigen eine kompakte Einrichtungsseite, starten dieselbe
Rust-Client-Runtime und öffnen danach dieselbe lokale Client-Oberfläche im
Telefonformat wie die Desktop-Runtime. Toolchain-Einrichtung, Berechtigungen
und Hinweise zur Validierung auf Mobilgeräten stehen in
[Mobile Tauri-Clients](mobile-clients.de.md).

Für einen zweiten lokalen Client änderst Du die Benutzer-ID. Ist der
gewünschte Port der lokalen Oberfläche schon belegt, wählt die App einen
anderen:

```sh
cargo run -p app --features native --bin app-native -- --user-id 2
```

Die Bridge für Produktionsaudio hat eine eigene Tauri-Desktop-Hülle. Nutze sie
auf einem vMix-, PA-, Recorder- oder Hallen-Audio-Rechner, wenn mehrere
Bridge-Routen aus einer Desktop-App verwaltet werden sollen:

```sh
cargo run -p bridge-app --features native --bin bridge-app-native
```

Die Bridge-Desktop-App öffnet den Bridge-Manager für mehrere Routen in einem
Tauri-Fenster, speichert `intercom-bridge-app.json` und startet pro Route
einen `bridge`-Prozess. Der Standard-Dateiname bleibt aus Kompatibilität mit
vorhandenen Bridge-Konfigurationen erhalten. Schließen des nativen Fensters
beendet die gestarteten Routenprozesse. Release-Binary oder Plattformpaket
baust Du mit:

```sh
cargo build -p bridge-app --features native --bin bridge-app-native --release
clients/bridge-app/scripts/package-native.sh
```

Für einen Start-Smoke-Test ohne Oberfläche den Startplan ausgeben. Das native
Binary verwendet standardmäßig `window_mode = "native"` und sollte einen
freien Port für die lokale Oberfläche wählen:

```sh
cargo run -p app --features native --bin app-native -- --print-launch-plan --local-ui-bind 127.0.0.1:0
```

Aktuelle Ansichten von App-Einstellungen, Tauri-Bedienkonsole, lokaler
Desktop-Oberfläche, Pi-Browseroberfläche, Mobile-Einrichtung und Bridge-App
sind in [Screenshots der Client-Oberfläche](client-ui-screenshots.de.md)
gesammelt.

## Native Bedienelemente

Tray/Menü bieten:

- `Open Operator Window`
- `App Settings`
- `Refresh Status`
- `Mute`
- `Unmute`
- `Start Talk`
- `Stop Talk`
- `Quit`

Diese Bedienelemente rufen, wo möglich, die vorhandene lokale HTTP-API auf. Ist
`--local-ui-token` gesetzt, schickt das Tray-Menü es als Bearer-Token mit.

## Einstellungsfenster

`App Settings` öffnet ein Tauri-Asset-Fenster, das auf
`intercom-app-settings.json` oder dem mit `--config-file` angegebenen Pfad
beruht. Der Standard-Dateiname bleibt aus Kompatibilität mit vorhandenen
App-Host-Konfigurationen erhalten.

Im Einstellungsfenster lassen sich bearbeiten:

- Server-/Steueradressen
- Benutzer-ID
- TX-/Hörkanäle beim Start
- angekündigte Tasten und Hotkeys bei fokussiertem Fenster
- Codec, Verstärkungen, Jitter, Eingangs-Backend und Suchmuster für
  Audiogeräte
- Bind-Adresse, Token und Fenstermodus der lokalen Oberfläche

Gespeicherte Starteinstellungen gelten beim nächsten Start des nativen
Clients. Routen, Sprechen, Codec, Verstärkung und Tasten werden live
weiterhin über die Bedienoberfläche und die vom Server verwaltete Steuerebene
bedient.

Unter macOS versuchen die Eingangs-Backends `auto` und `voice-processing` für
das Standardmikrofon zuerst Apples VoiceProcessingIO, bevor sie auf den rohen,
portablen Aufnahmeweg zurückfallen. Wähle `raw`, wenn Du Hardware-Eingänge
testest oder ein bestimmtes `input_device`-Muster nötig ist. Der Stats-Dialog
des Clients zeigt das angeforderte und das tatsächlich aktive Backend,
einschließlich eines etwaigen Hinweises zum Fallback.

Apples Modus „Sprachisolation“ (Voice Isolation) lässt sich nicht über eine
öffentliche API programmatisch setzen. AVFoundation stellt
`preferredMicrophoneMode` und `activeMicrophoneMode` nur lesend bereit; der
Benutzer wählt den Modus im Kontrollzentrum. Zusätzlich gibt es eine
System-Methode, um die Auswahl des Mikrofonmodus zu öffnen. Der native Client
zeigt deshalb den aktiven bzw. bevorzugten macOS-Mikrofonmodus in den Stats an
und bietet `Open Controls` als direkten Sprung zu dieser Auswahl. Dort wählst
Du Sprachisolation; die App kann das Ergebnis prüfen, die Einstellung im
Kontrollzentrum aber nicht stillschweigend erzwingen.

Die vom Server verwaltete `processing`-Konfiguration steuert das
Bereinigungsprofil für die Aufnahme, das der native Client und die
Rückfall-DSP des Servers nutzen. `engine = "built_in"` nutzt die leichte
Echtzeitkette des Servers, `engine = "webrtc"` startet das mitgelieferte
WebRTC Audio Processing Module im Server-Binary, und `engine = "rnnoise"`
führt serverseitig RNNoise auf dekodierten 48-kHz-Frames aus. Das Array
`pipeline` kann mehrere Stufen nacheinander ausführen, zum Beispiel
`webrtc -> built_in` für die Bereinigung eines Laptop-Mikrofons mit leichtem
abschließendem Gate/Kompressor. `engine = "deepfilternet"` führt kompatible
ONNX-Modelle (`.tar.gz`) über das mitgelieferte Rust/Tract-Worker-Backend des
Servers aus, oder vollständige Core-ML-Paketordner über Apple Core ML, wenn der
Server für macOS mit `processing-deepfilternet-coreml` gebaut ist. Es meldet
einen Fallback-Status, wenn das gewählte Modell nicht lädt oder nicht
hinterherkommt. Die Felder `deep_filter_backend` und `apple_compute_units`
wählen Backend und Apple-Rechenziel; ONNX-Archive nutzen Tract,
Core-ML-Paketordner nutzen auf unterstützten macOS-Builds Core ML. Ein
macOS-Server lässt sich mit `--features macos-accelerated` bauen; das enthält
WebRTC, RNNoise, DeepFilterNet, Core-ML-Paket-Inferenz und
whisper.cpp-Metal-Unterstützung für die eingebaute Transkription. Die
Tauri-App „macOS Server“ aktiviert diesen Funktionsumfang über ihr
Build-Feature `native`.
Nutze `voice_isolation` für Laptop-Mikrofone und Umgebungen mit viel
Tastaturgeräusch, `voice` für den normalen GreenLine-Einsatz, `broadcast` für
weniger aggressives Gating und `raw` für externe Audio-Interfaces. Ist
`native_voice_processing` aktiviert, nutzen macOS-Clients wo möglich
VoiceProcessingIO; die Wahl eines bestimmten Eingangsgeräts erzwingt trotzdem
das rohe, portable Backend.

## Laufzeit-Lebenszyklus

Der Tauri-Prozess startet die Desktop-Runtime in einem Rust-Hintergrund-Thread.
Beim Beenden der Tauri-App schickt sie der Runtime ein ausdrückliches
Shutdown-Signal, bevor sie auf den Thread wartet. So endet die native App
sauberer, als wenn der Prozess abrupt verworfen würde.

## Paketierung

Release-Binary bauen:

```sh
cargo build -p app --features native --bin app-native --release
```

Plattformpakete aus dem App-Crate bauen, wenn die Tauri-CLI installiert ist:

```sh
cargo install tauri-cli --version '^2'
clients/app/scripts/package-native.sh
```

Ohne Argumente wählt das Hilfsskript einen zurückhaltenden Standard für den
jeweiligen Rechner:

- macOS: `--bundles app`
- Linux: `--bundles appimage deb`
- Windows: `--bundles nsis`

Auf diesem macOS-Entwicklungsrechner ist das `.app`-Bundle-Ziel geprüft mit:

```sh
cargo build -p app --features native --bin app-native --release
clients/app/scripts/package-native.sh --bundles app
```

Die geprüfte `.app`-Ausgabe landet unter
`target/release/bundle/macos/GreenLine.app`.
Das `.dmg`-Ziel erreicht hier zwar Tauris erzeugtes DMG-Skript, braucht aber
noch einen Durchlauf in einer richtigen lokalen macOS-Paketierumgebung, bevor
es als releasefähig gilt. In diesem Workspace scheitert `hdiutil` derzeit beim
Erstellen des Disk-Images mit `Device not configured`.

Aktuelle lokale Prüfung der nativen Hülle:

```sh
cargo test -p app --features native
cargo clippy -p app --features native --all-targets -- -D warnings
cargo run -p app --features native --bin app-native -- --print-launch-plan --local-ui-bind 127.0.0.1:0
cargo build -p app --features native --bin app-native --release
clients/app/scripts/package-native.sh --bundles app
```

Smoke-Checks für die Mobile-Projekte:

```sh
clients/app/scripts/mobile-doctor.sh
cd clients
ANDROID_HOME=/opt/homebrew/share/android-commandlinetools NDK_HOME=/opt/homebrew/share/android-commandlinetools/ndk/29.0.14206865 cargo tauri android init --ci --skip-targets-install
cargo tauri ios init --ci --skip-targets-install
./app/scripts/ios-dev.sh
./app/scripts/ios-build-sim.sh
APPLE_DEVELOPMENT_TEAM=TEAMID ./app/scripts/ios-device-build.sh
APPLE_DEVELOPMENT_TEAM=TEAMID ./app/scripts/ios-device-dev.sh
```

Für den ersten Start auf einem echten iPhone `ios-device-dev.sh` verwenden. Es
spricht ein angeschlossenes, vertrautes iPhone/iPad/iPod direkt an;
`ios-device-build.sh` erstellt ein generisches signiertes Gerätepaket und setzt
voraus, dass die Provisionierung das Gerät schon kennt. Das Dev-Skript gibt
Xcodes Flag `-allowProvisioningDeviceRegistration` mit, damit Xcode ein
vertrautes Zielgerät dem Entwicklerteam hinzufügen kann, sofern das Konto die
Berechtigung hat.

Bei `No Accounts` oder fehlendem Provisioning-Profil Xcode > Einstellungen >
Accounts öffnen, die Apple-ID für `APPLE_DEVELOPMENT_TEAM` hinzufügen und ein
Apple-Development-Zertifikat erstellen bzw. laden, bevor das Skript erneut
läuft.

Die Tauri-Bundle-Konfiguration liegt in `clients/app/tauri.conf.json`. Sie
zielt derzeit auf alle Paketformate, die das Host-Betriebssystem unterstützt,
und nutzt die Markenicons in `clients/app/icons`.

Erwartete Ausgaben je nach Host-Betriebssystem:

- macOS: `.app` und `.dmg`
- Windows: NSIS-`.exe` und/oder MSI
- Linux: `.AppImage`, `.deb` und/oder `.rpm`

Tauri kann nur die Plattformpakete erzeugen, die der aktuelle Rechner und die
installierten Systemabhängigkeiten unterstützen. Jede Plattform auf dieser
Plattform bauen oder auf einem für Tauri-Paketierung vorbereiteten CI-Runner.

## Branding

Das Quell-Icon ist `clients/app/icons/icon.svg`. Die erzeugten Bundle-Icons
liegen daneben. Sobald das endgültige Branding steht, die SVG ersetzen und
`icon.png`/`icon.ico` neu erzeugen.
