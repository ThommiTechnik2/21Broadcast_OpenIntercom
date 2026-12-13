# Hygiene des öffentlichen Repositorys

**Deutsch** | [English](public-repo-hygiene.md)

Für das öffentliche Repository wird eine frische Git-Historie verwendet. Dieser
Arbeitsstand enthielt früher lokalen State, erzeugte native Build-Ausgaben und
sehr große Build-Caches. Die alte `.git`-Objektdatenbank darf deshalb nicht
gepusht werden.

## Behalten

- Rust-/C-Quellcode, Cargo-Manifeste, Doku, Skripte, Schemas, App-Icons und die
  Tauri-Metadaten, die zum Neuerzeugen der Mobile-Projekte nötig sind.
- Kuratierte Metadaten externer Modelle in `intercom-models/manifest.json`.
- Kuratierte Git-LFS-Modell-Assets außerhalb von Whisper, die in
  `THIRD_PARTY_NOTICES.md` aufgeführt sind.
- Bereinigte Beispiel-Konfigurationsdateien.

## Ausschließen

- `target/`, Tauri-`build/`, Apple-`Externals/`, Android-Gradle-Build-Ausgaben,
  ESP32-Build-Ausgaben, `.xcarchive`, `.ipa`, `.apk`, Debug-Audio,
  `.DS_Store`, Finder-Duplikate und lokale Laufzeit-State-JSON-Dateien.
- Apple-Signing-Assets, Provisioning-Profile, Zertifikate, private Schlüssel
  und fest eingetragene Team-IDs.
- Heruntergeladene Whisper-Dateien (`.bin`/`.gguf`), erzeugte Core-ML-
  Modellpakete und nicht kuratierte große Modelldateien.

## Checkliste vor dem Veröffentlichen

```sh
cargo fmt --all -- --check
cargo test -p client-core
cargo test -p desktop
cargo test -p app
cargo test -p server --no-default-features
tools/check-version-sync.sh
python3 -m unittest tools/test_release_version.py
python3 tools/check-model-manifest.py
tools/check-generated-artifacts.sh
tools/check-public-secrets.sh
git status --short
git ls-files
```
