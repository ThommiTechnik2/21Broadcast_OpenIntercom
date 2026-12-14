# Branding

| Datei / File | Verwendung / Use |
|---|---|
| `greenline-wordmark.svg` | Quelle des Schriftzugs „GreenLine by 21Broadcast“ / source of the wordmark |
| `21broadcast-logo.svg` | Firmenlogo 21Broadcast / company logo |
| `21-appicon.svg` | Quelle des App-Icons / app icon source |
| `redline-logo.png`, `redline-logo-transparent.png` | Schriftzug als PNG (alter Dateiname, wird von Admin und Apps geladen) / wordmark PNG (legacy file name, loaded by admin and apps) |
| `redline-appicon.png` | App-Icon 1024 px, Eingabe für `cargo tauri icon` / app icon input for `cargo tauri icon` |

Die PNG-Kopien des Schriftzugs liegen zusätzlich in `server/admin/branding/`,
`clients/app/tauri-assets/branding/`, `clients/bridge-app/tauri-assets/branding/`
und `server-app/tauri-assets/branding/`. Bei einer Änderung alle ersetzen.

Copies of the wordmark PNG also live in the four `branding/` folders listed
above. Replace all of them when the wordmark changes.

## Schrift / Font

Die Logos sind als Vektorpfade gespeichert und brauchen keine installierte
Schrift. Gesetzt wurden sie in **Source Sans 3** (Bold Italic, Italic) von
Adobe, lizenziert unter der SIL Open Font License 1.1.

The logos are stored as vector paths and need no installed font. They were set
in **Source Sans 3** (Bold Italic, Italic) by Adobe, licensed under the SIL Open
Font License 1.1: https://github.com/adobe-fonts/source-sans

## App-Icons neu erzeugen / Regenerate App Icons

```sh
cd clients/app
cargo tauri icon branding/redline-appicon.png
```

Das schreibt `icons/` sowie die Icons in `gen/apple` und `gen/android`.
This writes `icons/` plus the icons in `gen/apple` and `gen/android`.
