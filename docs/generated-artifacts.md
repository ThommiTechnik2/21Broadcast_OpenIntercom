# Richtlinie für erzeugte Artefakte / Generated Artifact Policy

[Deutsch](#deutsch) | [English](#english)

## Deutsch

Die maßgebliche Quelle für die mobile Tauri-App liegt in `clients/app`:
Rust-Quellen, `tauri.conf.json`, `tauri.ios.conf.json`, `Info.ios.plist`,
App-Icons, `tauri-assets` und Skripte. Erzeugte Apple- und Android-Projekte
unter `clients/app/gen` sind nur dort erlaubt, wo Tauri eingecheckte
Metadaten des nativen Projekts braucht.

Build-Produkte sind kein Quellcode. Nicht committen: Tauri-Apple-Build-Ordner,
statische `Externals`-Bibliotheken, `.xcarchive`, `.ipa`, Android-Gradle-Build-
Ausgaben, ESP32-Build-Ausgaben, lokale State-JSON-Dateien, Debug-Audio,
`.DS_Store` und Finder-Duplikate.

Heruntergeladene Whisper-Dateien (`.bin`/`.gguf`) und erzeugte Core-ML-
Modellpakete sind lokale Assets, die in `intercom-models/manifest.json`
beschrieben sind. Sie werden nicht committet. Große, freigegebene Modelldateien
außerhalb von Whisper gelten nur dann als Quelle, wenn sie zum kuratierten
Git-LFS-Satz gehören, der in `THIRD_PARTY_NOTICES.md` dokumentiert ist. Keine
ungeprüften Modellgewichte oder Modellarchive committen.

Vor dem Committen umfangreicher Änderungen an Mobile oder Build diese Prüfung
ausführen:

```sh
tools/check-generated-artifacts.sh
tools/check-public-secrets.sh
```

Meldet das Skript eingecheckte erzeugte Ausgaben, entferne sie aus dem Index
und erzeuge sie bei Bedarf lokal neu.

## English

The source of truth for the Tauri mobile app lives in `clients/app`: Rust
sources, `tauri.conf.json`, `tauri.ios.conf.json`, `Info.ios.plist`, app icons,
`tauri-assets`, and scripts. Generated Apple and Android projects under
`clients/app/gen` are allowed only where Tauri needs checked-in native project
metadata.

Build products are not source. Do not commit Tauri Apple build folders,
`Externals` static libraries, `.xcarchive`, `.ipa`, Android Gradle build
outputs, ESP32 build output, local state JSON, debug audio, `.DS_Store`, or
Finder duplicate files.

Downloaded Whisper `.bin`/`.gguf` files and generated Core ML model packages
are local assets described by `intercom-models/manifest.json`; do not commit
them. Large approved non-Whisper model files are source only when they are part
of the curated Git LFS set documented in `THIRD_PARTY_NOTICES.md`. Do not
commit unreviewed model weights or model archives.

Use this check before committing broad mobile/build changes:

```sh
tools/check-generated-artifacts.sh
tools/check-public-secrets.sh
```

If the script reports tracked generated output, remove it from the index and
regenerate it locally when needed.
