# Release-Automatisierung / Release Automation

[Deutsch](#deutsch) | [English](#english)

## Deutsch

Jeder Push auf `main`, der selbst kein Release ist, startet den
Release-Workflow. Der Workflow berechnet die nächste SemVer-kompatible
CalVer-Version (`YYYY.M.counter`), committet die Versionsänderungen als
`chore(release): vYYYY.M.N [skip release]`, taggt diesen Commit, baut
unsignierte Download-Artefakte und veröffentlicht ein GitHub-Release.

### Maßgebliche Quelle der Version

- `Cargo.toml`, `[workspace.package].version`
- `version`-Felder der Tauri-Apps
- Android `bundle.android.versionCode`

Lokal prüfst Du das mit:

```sh
tools/check-version-sync.sh
python3 -m unittest tools/test_release_version.py
```

### Artefakte der ersten Ausbaustufe

- macOS: GreenLine, GreenLine Bridge und GreenLine Server als `.app`-Zip-Archive.
  Die Server-App wird mit dem `server-app`-Feature `macos-release-native`
  gebaut. Das aktiviert die native Tauri-Oberfläche, alle optionalen
  Server-Engines, die Build-Unterstützung für Whisper Metal/Core ML und die
  Unterstützung für DeepFilterNet-Core-ML-Pakete. Bundle-, Cargo- und
  CMake-Deployment-Target ist macOS 10.15, weil der native Whisper-Build
  C++-Filesystem-APIs nutzt. Der macOS-Workflow installiert `abseil`, `cmake`,
  `meson`, `ninja` und `pkg-config` für die nativen Audio-Abhängigkeiten.
- Windows: NSIS-Installer für GreenLine und GreenLine Bridge.
- Linux: AppImage-/deb-Pakete für GreenLine und GreenLine Bridge.
- Android: GreenLine als Debug-/Sideload-APK.
- iOS: GreenLine als Simulator-`.app`-Zip. Sind die Apple-Signing-Secrets
  eingerichtet, veröffentlicht der Workflow zusätzlich eine signierte
  Geräte-`.ipa` für provisionierte iPhones und iPads.

### Pi-Build (eigener Workflow)

`.github/workflows/pi.yml` baut bei jedem Push auf `main`, der Clients, `common`
oder Cargo-Dateien ändert, `pi` und `deck` für den Raspberry Pi (aarch64, Runner
`ubuntu-22.04-arm`, läuft auf Pi OS Bookworm). Ergebnis ist das Actions-Artefakt
`greenline-pi-aarch64` (30 Tage), kein Release-Asset. Er lässt sich auch von Hand
über „Run workflow“ starten. Installation: [clients/deck/README.md](../clients/deck/README.md).

### iOS-Signierung für GitHub-Releases

Die von GitHub gehosteten macOS-Runner können ohne Apple-Signing-Material keine
iOS-Installation für echte Geräte erzeugen. Damit GitHub-Releases eine
installierbare IPA enthalten, müssen diese Repository-Secrets angelegt sein:

- `APPLE_DEVELOPMENT_TEAM`
- `IOS_CERTIFICATE_P12_BASE64`
- `IOS_CERTIFICATE_PASSWORD`
- `IOS_PROVISIONING_PROFILE_BASE64`

`IOS_CERTIFICATE_P12_BASE64` ist ein Base64-kodiertes `.p12`-Signing-Zertifikat.
`IOS_PROVISIONING_PROFILE_BASE64` ist ein Base64-kodiertes Provisioning-Profil
für `com.intercomsuite.client`. Solange diese Secrets fehlen, veröffentlicht
das Release trotzdem ein iOS-Simulator-Paket und einen erklärenden Hinweis zur
Signierung.

## English

Every non-release push to `main` runs the release workflow. The workflow computes
the next SemVer-compatible CalVer version (`YYYY.M.counter`), commits the version
updates as `chore(release): vYYYY.M.N [skip release]`, tags that commit, builds
unsigned downloadable artifacts, and publishes a GitHub Release.

### Version Source Of Truth

- `Cargo.toml` `[workspace.package].version`
- Tauri app `version` fields
- Android `bundle.android.versionCode`

Use these checks locally:

```sh
tools/check-version-sync.sh
python3 -m unittest tools/test_release_version.py
```

### First-Pass Artifacts

- macOS: GreenLine, GreenLine Bridge, and GreenLine Server `.app` zip archives. The
  server app is built with `server-app` feature `macos-release-native`, enabling
  the native Tauri shell plus all optional server engines, Whisper Metal/Core ML
  build support, and DeepFilterNet Core ML package support. Its bundle, Cargo,
  and CMake deployment targets are macOS 10.15 because the native Whisper build
  uses C++ filesystem APIs. The macOS workflow installs `abseil`, `cmake`,
  `meson`, `ninja`, and `pkg-config` for the native audio dependencies.
- Windows: GreenLine and GreenLine Bridge NSIS installers.
- Linux: GreenLine and GreenLine Bridge AppImage/deb bundles.
- Android: GreenLine debug/sideload APK.
- iOS: GreenLine simulator `.app` zip. When Apple signing secrets are
  configured, the workflow also publishes a signed device `.ipa` for
  provisioned iPhone/iPad installs.

### Pi Build (Separate Workflow)

`.github/workflows/pi.yml` builds `pi` and `deck` for the Raspberry Pi (aarch64,
runner `ubuntu-22.04-arm`, runs on Pi OS Bookworm) on every push to `main` that
touches clients, `common`, or Cargo files. The result is the Actions artifact
`greenline-pi-aarch64` (30 days), not a release asset. It can also be started by
hand via "Run workflow". Installation: [clients/deck/README.md](../clients/deck/README.md).

### iOS GitHub Release Signing

GitHub-hosted macOS runners cannot create a physical-device iOS install without
Apple signing material. Add these repository secrets before expecting a
device-installable IPA on GitHub releases:

- `APPLE_DEVELOPMENT_TEAM`
- `IOS_CERTIFICATE_P12_BASE64`
- `IOS_CERTIFICATE_PASSWORD`
- `IOS_PROVISIONING_PROFILE_BASE64`

`IOS_CERTIFICATE_P12_BASE64` is a base64-encoded `.p12` signing certificate.
`IOS_PROVISIONING_PROFILE_BASE64` is a base64-encoded provisioning profile for
`com.intercomsuite.client`. Until those secrets exist, the release still
publishes an iOS simulator bundle and an explanatory signing note.
