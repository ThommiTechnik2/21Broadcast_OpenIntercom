# Modell-Assets

**Deutsch** | [English](model-assets.md)

Das Repository verwaltet Quellcode und kleine Metadaten in Git. Große
Modellgewichte sind kuratierte externe Downloads von Hugging Face. Sie dürfen
nicht committet werden, es sei denn, sie sind ausdrücklich freigegebene
Git-LFS-Assets.

## Katalog

Die unterstützten Modell-Assets stehen in `intercom-models/manifest.json`.
Das Manifest umfasst:

- `transcription`: Whisper-/whisper.cpp-Assets im GGML-/GGUF-Format.
- `deepfilternet_onnx`: DeepFilterNet3-ONNX-Archive für die Tract-Runtime.
- `deepfilternet_coreml`: lokal erzeugte oder künftig gehostete Core-ML-Pakete.

Die System-Seite der Server-Administration liest denselben Katalog über
`/admin/api/models/catalog`. Sie zeigt an, ob ein Modell installiert ist,
fehlt oder gerade geladen wird, und startet manuelle Downloads über
`/admin/api/models/download`. Downloads akzeptieren nie eigene URLs; das
Manifest muss eine Hugging-Face-URL und eine SHA-256-Prüfsumme liefern.
Empfehlungen im Transkriptionskatalog sollten durch Ergebnisse aus
[docs/transcription-benchmarks.de.md](transcription-benchmarks.de.md) belegt
sein, bevor Standardwerte geändert werden.

## Aktuelle Modelle

| Modell | Kategorie | Lokaler Dateiname | Größe | SHA-256 |
| --- | --- | --- | ---: | --- |
| Whisper large-v3-turbo | transcription | `ggml-large-v3-turbo.bin` | 1,5 GiB | `1fc70f774d38eb169993ac391eea357ef47c88757ef72ee5943879b7e8e2bc69` |
| Whisper large-v3-turbo Q8_0 | transcription | `ggml-large-v3-turbo-q8_0.bin` | 834 MiB | `317eb69c11673c9de1e1f0d459b253999804ec71ac4c23c17ecf5fbe24e259a1` |
| Distil-Whisper large-v3 GGML | transcription | `ggml-distil-large-v3.bin` | 1,4 GiB | `2883a11b90fb10ed592d826edeaee7d2929bf1ab985109fe9e1e7b4d2b69a298` |
| Whisper large-v3-turbo Q5_0 | transcription | `ggml-large-v3-turbo-q5_0.bin` | 547 MiB | `394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2` |
| DeepFilterNet3 ONNX | deepfilternet_onnx | `DeepFilterNet3_onnx.tar.gz` | 7,98 MiB | `c94d91f70911001c946e0fabb4aa9adc37045f45a03b56008cb0c8244cb63616` |
| DeepFilterNet3 Low-Latency ONNX | deepfilternet_onnx | `DeepFilterNet3_ll_onnx.tar.gz` | 36,4 MiB | `5998e58e8ba0e09bb76986ef97b84afa065a571ef282d4a1222f341e3251cf3a` |

Standardmodell herunterladen:

```sh
tools/download-whisper-models.py
```

Verfügbare Modelle auflisten:

```sh
tools/download-whisper-models.py --list
```

Ein bestimmtes Modell herunterladen:

```sh
tools/download-whisper-models.py whisper-large-v3-turbo-q8_0
```

DeepFilterNet-ONNX-Assets herunterladen:

```sh
tools/download-whisper-models.py --category deepfilternet_onnx
```

Heruntergeladene Dateien landen standardmäßig im `destination_dir`, das im
Katalog für das jeweilige Modell angegeben ist. Downloader und Server prüfen
vor der Installation beide die SHA-256-Prüfsumme.

## Core-ML-Pakete

Core-ML-Pakete für DeepFilterNet lassen sich lokal erzeugen und prüfen, bevor
sie gehostet werden:

```sh
tools/convert-deepfilternet-coreml.py --input deepfilternet-models/DeepFilterNet3_onnx.tar.gz --archive
tools/convert-deepfilternet-coreml.py --input deepfilternet-models/DeepFilterNet3_ll_onnx.tar.gz --package-name DeepFilterNet3_ll_coreml --archive
swift tools/verify-deepfilternet-coreml.swift deepfilternet-coreml-models/DeepFilterNet3_ll_coreml
```

Das Paketverzeichnis wird unter `deepfilternet-coreml-models/` installiert und
gilt als vorhanden, wenn es `config.ini`, `enc.mlmodelc`, `erb_dec.mlmodelc`,
`df_dec.mlmodelc` und `metadata.json` enthält. Aktuelle `coremltools`-Versionen
konvertieren ONNX nicht mehr direkt. Der Konverter weicht deshalb auf eine
ONNX-Vereinfachung plus PyTorch-Brücke aus und erzeugt den Trace mit einer
festen Sequenzlänge; `--sequence-len` ist standardmäßig `1`. Sobald ein Paket gehostet
ist, trägst Du die kuratierte Hugging-Face-URL und die SHA-256-Prüfsumme ins
Manifest ein, um Downloads zu ermöglichen. Der Swift-Prüfer lädt jedes
kompilierte Core-ML-Modell mit Apples Runtime und führt Vorhersagen mit
Null-Eingaben gegen die Shapes aus den Metadaten aus. Die Audio-Pipeline des
Servers wird dabei nicht durchlaufen.

## LFS-Richtlinie

Whisper-`.bin`-Dateien und erzeugte Core-ML-Pakete nicht in Git LFS verwalten.
CI und Releases checken das Repository bewusst ohne lokale Modell-Downloads aus.

Die einzigen verbleibenden LFS-Assets sind kuratierte Modellarchive außerhalb
von Whisper oder eingebettete Modell-Assets von App/Server, die in
[THIRD_PARTY_NOTICES.de.md](../THIRD_PARTY_NOTICES.de.md) dokumentiert sind.
