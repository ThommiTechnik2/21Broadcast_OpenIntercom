# Mobile Tauri-Clients

**Deutsch** | [English](mobile-clients.md)

`clients/app` enthält die erste mobile Tauri-2-Hülle für iOS und Android für
den GreenLine-Client. Die mobile App nutzt dieselbe Rust-Client-Runtime,
dasselbe Steuerprotokoll, denselben UDP-Audiotransport, dieselben Codecs,
dieselbe lokale Oberfläche und dasselbe vom Server verwaltete
Konfigurationsmodell wie die Desktop-App.

## Laufzeitmodell

Unter iOS und Android ruft Tauri den mobilen Rust-Einstiegspunkt auf, den das
`app`-Crate exportiert. Die mobile Hülle öffnet `tauri-assets/mobile.html` als
Einrichtungsseite. Dort gibt der Bediener die Server-/Steueradressen und die
Startwerte ein. Danach startet die vorhandene Client-Runtime in einem
Rust-Hintergrund-Thread. Sobald die Runtime läuft, wechselt die Hülle zur
selben Client-Oberfläche im Telefonformat wie am Desktop. Sie wird hier aber
als gebündelte Tauri-Assets ausgeliefert und spricht über Tauri-IPC-Befehle
statt über den lokalen HTTP-Server des Desktops. Diese Oberfläche ist die
Hauptansicht auf dem Telefon. Die Einrichtungsseite bleibt über die nur mobil
vorhandene Taste `Setup` in der lokalen Oberfläche bzw. die Taste `Controls`
auf der Einrichtungsseite erreichbar.

Die mobilen Einstellungen liegen im App-Konfigurationsordner der Plattform als
`intercom-app-settings.json`. Die Einstellungsseite deaktiviert die lokale
HTTP-Oberfläche des Desktops, weil die mobile Bedienoberfläche in der
Tauri-App gebündelt ist und per IPC mit Rust spricht.

Unter iOS bietet die Einrichtungsseite zusätzlich eine Auswahl gespeicherter
und zuletzt genutzter Server. `Scan` durchsucht das LAN nach
Bonjour-Diensten `_intercom-suite._tcp.local` und übernimmt Audio-, Steuer- und
Admin-Adressen aus den TXT-Metadaten des Servers. Wird die Berechtigung für das
lokale Netzwerk verweigert oder gibt es im LAN kein Bonjour, bleibt die
manuelle Eingabe von Audio- und Steueradresse als Ausweichweg.

Ansichten der mobilen Einrichtungsseite und der paketierten Tauri-
Bedienkonsole findest Du in
[Screenshots der Client-Oberfläche](client-ui-screenshots.de.md).

## Berechtigungen

iOS:

- `NSMicrophoneUsageDescription` für die Live-Aufnahme im Intercom.
- `NSLocalNetworkUsageDescription` für den Zugriff auf den Server per UDP und
  WebSocket im LAN.
- `NSBonjourServices = _intercom-suite._tcp` für die Server-Suche im LAN.
- `UIBackgroundModes = audio`, damit sich laufendes Intercom-Audio im
  Hintergrund überhaupt testen lässt.
- App Transport Security erlaubt lokale Netzwerkzugriffe und das Laden von
  Webinhalten für die in der App gehostete lokale Oberfläche.

Bevor die Rust-Audiostreams aufgebaut werden, konfiguriert iOS die
`AVAudioSession` als `PlayAndRecord` / `VoiceChat`, fragt die
Mikrofonberechtigung ab, bevorzugt 48 kHz, gibt standardmäßig über den
Lautsprecher aus und erlaubt Bluetooth-Routing. Bei Routenwechseln,
Unterbrechungen, Neustarts des Mediendienstes und beim Wechsel in den
Vordergrund wird die Session neu aktiviert. Die aktuelle Regel für V1 im
Hintergrund: Der bestehende Hör-/Sprechzustand bleibt erhalten, solange die
App im Hintergrund oder gesperrt ist. PTT-Bedienelemente auf dem Sperrbildschirm
gibt es noch nicht.

Android:

- `INTERNET` und `ACCESS_NETWORK_STATE` für Netzwerkzugriffe per UDP und
  WebSocket.
- `RECORD_AUDIO` und `MODIFY_AUDIO_SETTINGS` für Aufnahme und Wiedergabe.
- `WAKE_LOCK`, damit Audio-Sessions bei langen Tests stabil bleiben.
- `POST_NOTIFICATIONS`, `FOREGROUND_SERVICE` und
  `FOREGROUND_SERVICE_MICROPHONE` sind für die spätere Umsetzung des
  Foreground-Service-Lebenszyklus deklariert. Die aktuelle Activity fragt die
  Mikrofonberechtigung beim Start ab.
- Debug-Builds erlauben unverschlüsselten Verkehr, damit `ws://`-Steueradressen
  im LAN und die lokale HTTP-Client-Oberfläche während der Entwicklung
  funktionieren.

## Lokale Toolchain

Die macOS-Entwicklungsumgebung für dieses Repo:

```sh
brew install xcodegen libimobiledevice
brew install --cask android-commandlinetools
cargo install tauri-cli --locked
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools
export NDK_HOME=$ANDROID_HOME/ndk/29.0.14206865
export ANDROID_NDK=$NDK_HOME
export ANDROID_NDK_HOME=$NDK_HOME
export ANDROID_NDK_ROOT=$NDK_HOME
export CMAKE_MAKE_PROGRAM=/usr/bin/make
sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.1" "ndk;29.0.14206865"
```

Für die Arbeit mit dem iOS-Simulator unter Xcode 26 `cargo-tauri` 2.11.0 oder
neuer verwenden. Apple-Projekte, die von älteren Tauri-CLI-Versionen erzeugt
wurden, können eine eigene Xcode-Architektur `arm64-sim` auswählen. Dann bricht
clang mit einem ungültigen Target-Triple für den Simulator ab.

Die mobilen Rust-Targets installieren:

```sh
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
```

Den Doctor des Repos ausführen:

```sh
clients/app/scripts/mobile-doctor.sh
```

Native Projekte erzeugen oder aktualisieren:

```sh
cd clients/app
ANDROID_HOME=/opt/homebrew/share/android-commandlinetools \
NDK_HOME=/opt/homebrew/share/android-commandlinetools/ndk/29.0.14206865 \
ANDROID_NDK=/opt/homebrew/share/android-commandlinetools/ndk/29.0.14206865 \
ANDROID_NDK_HOME=/opt/homebrew/share/android-commandlinetools/ndk/29.0.14206865 \
ANDROID_NDK_ROOT=/opt/homebrew/share/android-commandlinetools/ndk/29.0.14206865 \
CMAKE_MAKE_PROGRAM=/usr/bin/make \
cargo tauri android init --ci --skip-targets-install
cargo tauri ios init --ci --skip-targets-install
```

Auf Geräten bzw. Simulatoren starten:

```sh
cd clients
ANDROID_HOME=/opt/homebrew/share/android-commandlinetools \
NDK_HOME=/opt/homebrew/share/android-commandlinetools/ndk/29.0.14206865 \
ANDROID_NDK=/opt/homebrew/share/android-commandlinetools/ndk/29.0.14206865 \
ANDROID_NDK_HOME=/opt/homebrew/share/android-commandlinetools/ndk/29.0.14206865 \
ANDROID_NDK_ROOT=/opt/homebrew/share/android-commandlinetools/ndk/29.0.14206865 \
CMAKE_MAKE_PROGRAM=/usr/bin/make \
cargo tauri android dev
./app/scripts/ios-dev.sh
```

Das iOS-Hilfsskript bootet den gewählten Simulator, wartet auf
`xcrun simctl bootstatus -b` und startet dann
`cargo tauri ios dev <device> --features=native`. Das vermeidet die
Race-Condition im CoreSimulator, bei der Tauri mit der Installation beginnt,
während der Simulator noch im Zustand `Shutdown` ist oder noch bootet. Der
Standard-Simulator ist `iPhone 17`; überschreiben lässt er sich mit:

```sh
IOS_SIMULATOR_NAME="iPhone 17 Pro" ./app/scripts/ios-dev.sh
```

Ein iOS-Simulator-Paket bauen, ohne es zu starten:

```sh
cd clients
./app/scripts/ios-build-sim.sh
```

Das erzeugte Debug-Simulator-Paket landet unter
`clients/app/gen/apple/build/arm64-sim/`.
Die iOS-Build-Konfiguration führt vorher `scripts/ios-clean-build-output.sh`
aus, weil `cargo tauri ios build` mit `Directory not empty` scheitern kann,
wenn es erneut auf ein vorhandenes Simulator-`.app`-Paket läuft. Das Skript
verschiebt veraltete erzeugte Ausgaben nach
`clients/app/gen/apple/build/.stale/`.

Die zusätzlichen Variablen für Android-NDK und CMake sind Absicht. Das Crate
`opus` baut das mitgelieferte Opus beim Cross-Kompilieren über CMake, und CMake
braucht auf diesem Apple-Silicon-Setup den NDK-Pfad ausdrücklich.

Die Entwicklung auf einem echten iPhone ist die Hürde, an der sich die
iOS-Reife entscheidet. Trage Deine Apple-Team-ID ein und starte das
Geräte-Hilfsskript aus `clients`:

```sh
APPLE_DEVELOPMENT_TEAM=TEAMID ./app/scripts/ios-device-build.sh
APPLE_DEVELOPMENT_TEAM=TEAMID ./app/scripts/ios-device-dev.sh
```

`ios-device-build.sh` braucht das Rust-Target `aarch64-apple-ios`, räumt
veraltete Tauri-Apple-Build-Ausgaben weg und baut ein für die Entwicklung
signiertes, generisches Gerätepaket. Standardmäßig ist es ein optimierter
Release-Build für Performancetests auf echten Geräten; setze
`IOS_BUILD_PROFILE=debug` nur, wenn Du ausdrücklich einen Debug-Build brauchst.
Das iPhone muss Deinem Apple-Entwicklerteam bereits bekannt sein, sonst
scheitert die Provisionierung, bevor eine App entsteht.
`ios-device-dev.sh` ist der Weg für den ersten Start auf einem echten Gerät und
bleibt in Tauris Debug-/Dev-Schleife: Es erkennt aus
`xcrun xctrace list devices` nur echte iPhones, iPads und iPods, verwirft Macs
und Simulatoren und startet dann `cargo tauri ios dev <device>
--features=native`, sodass Xcode direkt dieses Gerät anspricht. Außerdem gibt
es für Läufe auf echten Geräten Xcodes Flag
`-allowProvisioningDeviceRegistration` mit, weil die aktuelle Tauri-CLI nur
`-allowProvisioningUpdates` übergibt. Setze `IOS_DEVICE_ID` oder
`IOS_DEVICE_NAME`, wenn mehr als ein echtes Gerät angeschlossen ist oder Xcode
den Gerätenamen anders meldet.

Meldet Xcode `No Accounts` oder `No profiles for 'com.intercomsuite.client'`,
hat die App den Signierschritt erreicht, aber Xcode ist bei keinem Apple-Konto
angemeldet, das ein iOS-App-Development-Profil erstellen kann. Öffne Xcode >
Einstellungen > Accounts, füge die Apple-ID für `APPLE_DEVELOPMENT_TEAM` hinzu,
erstelle oder lade ein Apple-Development-Zertifikat und starte das Skript
erneut, mit angeschlossenem und vertrautem iPhone. Meldet Xcode trotz des
Registrierungs-Flags, dass das Gerät nicht registriert ist, trage die UDID des
iPhones im Apple-Developer-Portal für dieses Team von Hand ein. Meldet Xcode
danach, dass die Bundle-ID nicht verfügbar ist, ändere
`clients/app/tauri.conf.json` auf eine eindeutige Entwicklungs-ID, bevor Du
neu erzeugst und neu startest.

Android-Builds brauchen ein angeschlossenes Gerät oder einen Emulator und
akzeptierte SDK-Lizenzen.

## Server-Suche

Der Server kündigt sich standardmäßig per Bonjour/mDNS auf dem Steuerport an:

```sh
cargo run -p server -- --advertise-name "Studio GreenLine"
cargo run -p server -- --disable-discovery
```

Der angekündigte Dienst ist `_intercom-suite._tcp.local`. Die TXT-Metadaten
enthalten `audio_port`, `admin_port` (wenn die Admin-Oberfläche aktiv ist),
`name`, `version` und `auth`. iOS füllt damit die Serverauswahl und speichert
gewählte Profile in der mobilen Einstellungsdatei.

## Hinweise zur Validierung

Der erste mobile Meilenstein ist eine echte mobile Tauri-Hülle mit nativer
Projekteinrichtung, kein eigener Audio-Stack nur für Mobilgeräte.
Audioqualität und Zuverlässigkeit müssen trotzdem auf echter iOS-/Android-
Hardware geprüft werden. Mobile Betriebssysteme können Hintergrundarbeit
anhalten und Mikrofone anders routen als `cpal` am Desktop.

Bekannte offene Punkte:

- Ein Foreground-Service für Android für dauerhaften Intercom-Betrieb.
- Prüfung auf einem echten iPhone: Berechtigungen beim ersten Start,
  LAN-Suche, Duplex-Audio, Überleben im Hintergrund und bei Sperre,
  WLAN-Wechsel, Server-Neustarts und Bluetooth-Routenwechsel.
- Abstimmung eines mobilen Audio-Backends, falls die `cpal`-Standards nicht
  an die Qualität des Desktop-/macOS-Wegs heranreichen.
