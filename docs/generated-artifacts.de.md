# Richtlinie für erzeugte Artefakte

**Deutsch** | [English](generated-artifacts.md)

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
