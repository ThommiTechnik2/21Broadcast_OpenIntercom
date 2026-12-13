# Hinweise zu Drittanbieter-Komponenten

**Deutsch** | [English](THIRD_PARTY_NOTICES.md)

> Dies ist eine Übersetzung zur Information. Rechtlich verbindlich ist
> ausschließlich die englische Fassung in
> [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) sowie die jeweiligen
> Original-Lizenztexte.

Dieses Repository enthält Quellcode-Abhängigkeiten, die in den
Cargo-Manifesten deklariert sind, Download-Metadaten externer Modelle und
einen kleinen, kuratierten Satz weiterverbreiteter Modell-Assets. Die
Lizenz-Metadaten der Abhängigkeiten sollten vor dem Erstellen von
Binär-Releases geprüft werden.

## Weiterverbreitete Modell-Assets

### OpenAI Whisper / whisper.cpp

Externe Dateien, heruntergeladen von `ggerganov/whisper.cpp` auf Hugging Face:

- `intercom-models/ggml-large-v3-turbo.bin`
- `intercom-models/ggml-large-v3-turbo-q8_0.bin`
- `intercom-models/ggml-large-v3-turbo-q5_0.bin`

Diese Dateien werden weder in Git noch in Git LFS verwaltet. Das
Download-Manifest ist `intercom-models/manifest.json`; siehe
[docs/model-assets.de.md](docs/model-assets.de.md).

Whisper-Code und Modellgewichte werden von OpenAI unter der MIT-Lizenz
veröffentlicht. Die GGML-Konvertierungen von whisper.cpp werden vom
Upstream-Modell-Repository `ggerganov/whisper.cpp` unter MIT verbreitet. Siehe
<https://github.com/openai/whisper> und
<https://huggingface.co/ggerganov/whisper.cpp>.

### DeepFilterNet

Dateien:

- `deepfilternet-models/DeepFilterNet3_onnx.tar.gz`
- `deepfilternet-models/DeepFilterNet3_ll_onnx.tar.gz`

DeepFilterNet steht nach Wahl unter MIT oder Apache-2.0 (Dual-Lizenz) der
Upstream-Autoren. Siehe <https://github.com/Rikorose/DeepFilterNet>.

Wer DeepFilterNet-Modelle in veröffentlichten Arbeiten nutzt, zitiert die
entsprechenden DeepFilterNet-Paper, die in der Upstream-Dokumentation
aufgeführt sind.

### Supertonic

Dateien:

- `server/assets/supertonic/onnx/*.onnx`
- `server/assets/supertonic/onnx/*.json`
- `server/assets/supertonic/voice_styles/*.json`

Der Beispielcode von Supertonic steht unter der MIT-Lizenz. Das zugehörige
Modell wird von Supertone Inc. unter der OpenRAIL-M-Lizenz veröffentlicht.
Siehe <https://github.com/supertone-inc/supertonic>.

## Hinweise für Maintainer

- Whisper-`.bin`-Dateien aus Git und Git LFS heraushalten; stattdessen
  `intercom-models/manifest.json` aktualisieren.
- Verbleibende LFS-Modell-Assets in `.gitattributes` eng eingegrenzt halten.
- Keine weiteren Modellgewichte hinzufügen, bevor ihre
  Weiterverbreitungsbedingungen hier dokumentiert sind.
- Keine Binär-Releases veröffentlichen, bevor die Lizenzprüfung der
  Abhängigkeiten für genau dieses Release-Artefakt wiederholt wurde.
