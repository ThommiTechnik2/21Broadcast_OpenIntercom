# Mobile Tauri-Clients / Mobile Tauri Clients

[Deutsch](#deutsch) | [English](#english)

## Deutsch

`clients/app` enthält die erste mobile Tauri-2-Hülle für iOS und Android für
den GreenLine-Client. Die mobile App nutzt dieselbe Rust-Client-Runtime,
dasselbe Steuerprotokoll, denselben UDP-Audiotransport, dieselben Codecs,
dieselbe lokale Oberfläche und dasselbe vom Server verwaltete
Konfigurationsmodell wie die Desktop-App.

### Laufzeitmodell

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
[Screenshots der Client-Oberfläche](client-ui-screenshots.md#deutsch).

### Berechtigungen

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

### Lokale Toolchain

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

### Server-Suche

Der Server kündigt sich standardmäßig per Bonjour/mDNS auf dem Steuerport an:

```sh
cargo run -p server -- --advertise-name "Studio GreenLine"
cargo run -p server -- --disable-discovery
```

Der angekündigte Dienst ist `_intercom-suite._tcp.local`. Die TXT-Metadaten
enthalten `audio_port`, `admin_port` (wenn die Admin-Oberfläche aktiv ist),
`name`, `version` und `auth`. iOS füllt damit die Serverauswahl und speichert
gewählte Profile in der mobilen Einstellungsdatei.

### Hinweise zur Validierung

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

## English

`clients/app` contains the first iOS and Android Tauri 2 mobile shell for the
GreenLine client. The mobile app reuses the same Rust client runtime,
control protocol, UDP audio transport, codecs, local UI, and server-owned
configuration model as the desktop app.

### Runtime Model

On iOS and Android, Tauri calls the Rust mobile entry point exported from the
`app` crate. The mobile shell opens `tauri-assets/mobile.html` as the setup
page, lets the operator enter the server/control addresses and startup defaults,
then starts the existing client runtime on a background Rust thread. Once the
runtime is running, the shell navigates to the same phone-shaped client UI used
by desktop, but as bundled Tauri assets backed by Tauri IPC commands instead of
the desktop HTTP local UI server. That UI is the main client surface on mobile;
the setup page remains reachable through the mobile-only `Setup` button in the
local UI or the `Controls` button on the setup page.

The mobile settings file is stored in the platform app config directory as
`intercom-app-settings.json`. The settings page disables the desktop HTTP local
UI because the mobile control surface is bundled in the Tauri app and talks to
Rust through IPC.

On iOS, the setup page also keeps a saved/recent server picker. `Scan` browses
the LAN for Bonjour `_intercom-suite._tcp.local` services and fills the audio,
control, and admin addresses from the server TXT metadata. Manual audio/control
entry remains the fallback when local-network permission is denied or Bonjour is
not available on the LAN.

Visual references for the mobile setup page and packaged Tauri operator console
are in [Client UI Screenshots](client-ui-screenshots.md#english).

### Permissions

iOS:

- `NSMicrophoneUsageDescription` for live intercom capture.
- `NSLocalNetworkUsageDescription` for LAN UDP/WebSocket server access.
- `NSBonjourServices = _intercom-suite._tcp` for LAN server discovery.
- `UIBackgroundModes = audio` so the app can be evaluated for ongoing intercom
  audio while backgrounded.
- App Transport Security allows local networking and web content loads for the
  app-hosted local UI.

Before the Rust audio streams are built, iOS configures `AVAudioSession` as
`PlayAndRecord` / `VoiceChat`, requests microphone permission, prefers 48 kHz,
defaults output to the speaker, and allows Bluetooth routing. Route changes,
interruptions, media-service resets, and foreground transitions reactivate the
session. The current v1 background rule is to preserve the existing listen/talk
state while the app is backgrounded or locked; there are no lock-screen PTT
controls yet.

Android:

- `INTERNET` and `ACCESS_NETWORK_STATE` for UDP/WebSocket networking.
- `RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS` for capture/playback.
- `WAKE_LOCK` for keeping audio sessions stable during long-running tests.
- `POST_NOTIFICATIONS`, `FOREGROUND_SERVICE`, and
  `FOREGROUND_SERVICE_MICROPHONE` are declared for the later foreground-service
  lifecycle pass. The current activity requests microphone permission at startup.
- Debug builds allow cleartext traffic so LAN `ws://` control URLs and the
  local HTTP client UI work during development.

### Local Toolchain

The macOS development setup used for this repo is:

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

Use `cargo-tauri` 2.11.0 or newer for iOS simulator work with Xcode 26. Older
Tauri CLI-generated Apple projects can select a custom `arm64-sim` Xcode
architecture, which causes clang to fail with an invalid simulator target
triple.

Install the Rust mobile targets:

```sh
rustup target add aarch64-apple-ios aarch64-apple-ios-sim
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
```

Run the repo doctor:

```sh
clients/app/scripts/mobile-doctor.sh
```

Generate or refresh native projects:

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

Run on devices/simulators:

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

The iOS wrapper boots the selected simulator, waits for `xcrun simctl
bootstatus -b`, then runs `cargo tauri ios dev <device> --features=native`.
This avoids the CoreSimulator race where Tauri starts install while the
simulator is still in `Shutdown` or still booting. The default simulator is
`iPhone 17`; override it with:

```sh
IOS_SIMULATOR_NAME="iPhone 17 Pro" ./app/scripts/ios-dev.sh
```

Build an iOS simulator bundle without launching it:

```sh
cd clients
./app/scripts/ios-build-sim.sh
```

The generated debug simulator bundle is written under
`clients/app/gen/apple/build/arm64-sim/`.
The iOS build config also runs `scripts/ios-clean-build-output.sh` first because
`cargo tauri ios build` can fail with `Directory not empty` when rerun against
an existing simulator `.app` bundle. The script moves stale generated output to
`clients/app/gen/apple/build/.stale/`.

The extra Android NDK and CMake variables are intentional. The `opus` crate
builds bundled Opus through CMake when cross-compiling, and CMake needs the NDK
path explicitly on this Apple Silicon setup.

Physical iPhone development is the readiness gate for iOS. Set your Apple team
ID and run the device wrapper from `clients`:

```sh
APPLE_DEVELOPMENT_TEAM=TEAMID ./app/scripts/ios-device-build.sh
APPLE_DEVELOPMENT_TEAM=TEAMID ./app/scripts/ios-device-dev.sh
```

`ios-device-build.sh` requires the `aarch64-apple-ios` Rust target, clears stale
Tauri Apple build output, and builds a development-signed generic device
bundle. It defaults to an optimized release build for physical-device
performance testing; set `IOS_BUILD_PROFILE=debug` only when you specifically
need a debug build. It requires the iPhone to already be known to your Apple
development team or provisioning will fail before an app can be produced.
`ios-device-dev.sh` is the first-run physical-device path and stays on Tauri's
debug/dev loop: it detects only
physical iPhone/iPad/iPod entries from `xcrun xctrace list devices`, rejects
Mac and simulator entries, then runs `cargo tauri ios dev <device>
--features=native` so Xcode targets that device directly. It also injects
Xcode's `-allowProvisioningDeviceRegistration` flag for physical-device dev
runs, because the current Tauri CLI only passes `-allowProvisioningUpdates`.
Set `IOS_DEVICE_ID` or `IOS_DEVICE_NAME` when more than one physical device is
attached or Xcode reports the device name differently.

If Xcode reports `No Accounts` or `No profiles for 'com.intercomsuite.client'`,
the app has reached the signing step but Xcode is not signed in to an Apple
account that can create an iOS App Development profile. Open Xcode > Settings >
Accounts, add the Apple ID for `APPLE_DEVELOPMENT_TEAM`, create or download an
Apple Development certificate, then rerun the wrapper with the iPhone connected
and trusted. If Xcode reports that the device is not registered even with the
wrapper's device-registration flag, add the iPhone UDID manually in the Apple
Developer portal for that team. If Xcode then reports that the bundle
identifier is unavailable, change `clients/app/tauri.conf.json` to a unique
development identifier before regenerating/rerunning.

Android builds require a connected device/emulator and accepted SDK licenses.

### Server Discovery

The server advertises Bonjour/mDNS by default on the control port:

```sh
cargo run -p server -- --advertise-name "Studio GreenLine"
cargo run -p server -- --disable-discovery
```

The advertised service is `_intercom-suite._tcp.local`. TXT metadata includes
`audio_port`, `admin_port` when the admin UI is enabled, `name`, `version`, and
`auth`. iOS uses that metadata to populate the picker and persists selected
profiles in the mobile settings file.

### Validation Notes

The first mobile milestone is a real Tauri mobile shell and native project
setup, not a separate mobile-specific audio stack. Audio quality and reliability
must still be validated on actual iOS/Android hardware because mobile operating
systems can suspend background work and can route microphones differently than
desktop `cpal`.

Known follow-ups:

- A foreground-service implementation for Android long-running intercom use.
- Physical iPhone validation for first-run permissions, LAN discovery, duplex
  audio, background/lock survival, Wi-Fi changes, server restarts, and
  Bluetooth route changes.
- Mobile-specific audio backend tuning if `cpal` defaults do not match the
  quality of the desktop/macOS path.
