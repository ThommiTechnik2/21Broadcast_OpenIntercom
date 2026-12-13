# Benchmarks für die Transkription / Transcription Benchmarks

[Deutsch](#deutsch) | [English](#english)

## Deutsch

Die Transkription in GreenLine sollte anhand des gemessenen Verhaltens auf
echtem Intercom-Audio ausgewählt werden, nicht allein nach dem Ruf eines
Modells. Das Benchmark-Werkzeug hält die erste Version einfach: kuratierte
Mono-WAV-Korpora prüfen, Modellvorhersagen ausführen oder importieren,
WER/CER plus Latenz bewerten und wiederholbare JSON- und Markdown-Berichte
schreiben.

> Hinweis zu den Tabellen: Messwerte sind aus dem englischen Original
> unverändert übernommen, auch mit Dezimalpunkt.

### Audio für den Einstieg

Öffentliche Beispiele nur für den Einstieg verwenden. Sie helfen, das Werkzeug
zu prüfen und offensichtliche Modell- bzw. Runtime-Probleme zu finden, ersetzen
aber keine GreenLine-Aufnahmen aus Sport-Kommunikation, von Schiedsrichtern,
Bedienern, mit Hallengeräuschen, von Mobil-Clients und mit den tatsächlichen
Bereinigungs-Pipelines.

| Korpus | Einsatz | Hinweise |
| --- | --- | --- |
| LibriSpeech dummy | Winziges Smoke-Fixture für CI | Sehr kleine, saubere englische Clips mit Transkripten. |
| LibriSpeech ASR | Saubere Basis | Gut für Plausibilitätsprüfungen, nicht repräsentativ für Intercom-Audio. |
| Hugging Face LibriSpeech test_wavs | Kleines, herunterladbares Smoke-Fixture | Der Suite-Runner kann drei saubere WAVs plus Transkripte für lokale ASR-Prüfungen herunterladen. |
| MUSAN | Quelle für Störgeräusch-Überlagerung | Mit Sprache mischen, um wiederholbare Fälle mit Publikum/Musik/Rauschen zu erzeugen. |
| Common Voice Spontaneous English | Natürlichere Sprache | Nützlich für Zögern und weniger vorformulierten Vortrag. |
| AMI Meeting Corpus | Überlappende Sprache mehrerer Sprecher | Nützlich für Durcheinanderreden und Stressfälle mit Raummikrofon. |

Kein rohes Benchmark-Audio committen, außer es ist ausdrücklich bereinigt und
freigegeben. Lokale Korpora in einem ignorierten Artefakt-Ordner oder an einem
externen Speicherort ablegen.

### Korpus-Format

Das Korpus der Version 1 ist eine JSON-Datei neben ihrem Audio-Ordner. Jedes
Segment verweist auf ein Mono-WAV und enthält genug Metadaten, um das
ASR-Ergebnis zu reproduzieren.

```json
{
  "version": 1,
  "name": "redline-local-smoke",
  "segments": [
    {
      "id": "iphone-operator-clean-001",
      "audio": "audio/iphone-operator-clean-001.wav",
      "expected_text": "Ref one check, clock is stopped at twelve seconds.",
      "device": { "kind": "mobile", "name": "iPhone 13" },
      "route": { "channel": "referees", "role": "operator" },
      "noise": { "kind": "venue", "snr_db": 12 },
      "cleanup": { "pipeline": "deepfilternet+normalization" },
      "codec": "opus",
      "gain": { "rms_dbfs": -23.4, "peak_dbfs": -6.2 },
      "vad": { "enabled": true, "threshold": 0.02 },
      "segment": {
        "mode": "reliable",
        "chunk_ms": 18000,
        "overlap_ms": 1600,
        "prompt": "Sports officiating intercom."
      }
    }
  ]
}
```

Aufnahme-Sessions von GreenLine erzeugen bereits pro Client Mono-WAV-Dateien
namens `user-<id>.wav` plus `metadata.jsonl`. Der Unterbefehl `capture` macht
aus diesen Sessions dieses Korpus-Format, wenn er die Referenz-Transkripte und
die für den Testfall verwendeten Einstellungen zu Bereinigung und
Segmentierung bekommt.

### Das Werkzeug ausführen

Ein Korpus prüfen:

```sh
python3 tools/transcription_benchmark.py validate path/to/corpus.json
```

Eine vorhandene GreenLine-Aufnahme-Session in ein Korpus umwandeln:

```sh
python3 tools/transcription_benchmark.py capture intercom-recordings/session-123 \
  --transcripts path/to/session-123-transcripts.json \
  --out artifacts/transcription-benchmarks/session-123/corpus.json \
  --device-kind mobile \
  --device-name "iPhone 13" \
  --noise-kind venue \
  --cleanup-pipeline deepfilternet+normalization \
  --mode reliable \
  --chunk-ms 18000 \
  --overlap-ms 1600 \
  --prompt "Sports officiating intercom."
```

Transkript-Zuordnungen können Einträge über `user-1`, `1` oder die erzeugte
Segment-ID `session-123-user-1` ansprechen:

```json
{
  "users": {
    "user-1": {
      "text": "Ref one check, clock is stopped at twelve seconds.",
      "notes": "iPhone operator, venue noise under scoreboard music."
    }
  }
}
```

Feste Vorhersagen bewerten:

```sh
python3 tools/transcription_benchmark.py score path/to/corpus.json \
  --predictions path/to/predictions.json \
  --model-id whisper-large-v3-turbo-q8_0 \
  --out-json artifacts/transcription-benchmarks/q8.json \
  --out-md artifacts/transcription-benchmarks/q8.md
```

Vorhersagedateien können eine Segment-Zuordnung oder eine Segment-Liste sein:

```json
{
  "model_id": "fixture-model",
  "segments": {
    "iphone-operator-clean-001": {
      "text": "ref one check clock is stopped at twelve seconds",
      "latency_ms": 842.5
    }
  }
}
```

Einen lokalen Adapter-Befehl ausführen, der das Transkript einer Audiodatei auf
stdout ausgibt:

```sh
python3 tools/transcription_benchmark.py run path/to/corpus.json \
  --model-id whisper-large-v3-turbo-q8_0 \
  --model-path intercom-models/ggml-large-v3-turbo-q8_0.bin \
  --command-template 'tools/asr-adapters/whisper_stdout.sh --model {model_path} --audio {audio}' \
  --out-json artifacts/transcription-benchmarks/q8.json \
  --out-md artifacts/transcription-benchmarks/q8.md
```

Die Befehlsvorlage wird ohne Shell aufgeteilt und unterstützt die Platzhalter
`{audio}`, `{audio_path}`, `{segment_id}`, `{model_id}` und `{model_path}`.

Die macOS-Whisper-/Metal-Suite gegen jedes installierte Transkriptionsmodell
aus dem Manifest ausführen:

```sh
python3 tools/run_transcription_benchmarks.py \
  --build-adapter \
  --download-librispeech-smoke-corpus \
  --out-dir artifacts/transcription-benchmarks/hf-librispeech-cpu \
  --features transcription-whisper \
  --prompt "Clean read English speech."
```

Dieser Befehl baut `server/src/bin/transcription_benchmark_whisper.rs`, lädt
ein kleines, kuratiertes LibriSpeech-Smoke-Korpus aus WAVs und Transkripten
von Hugging Face, führt jedes installierte Whisper-Modell einmal aus (das Modell
bleibt für das ganze Korpus geladen) und schreibt Berichte pro Modell plus
`summary.md`. Das nur als sauberen Performance-Smoke-Test unter macOS nutzen;
echte Empfehlungen brauchen weiterhin GreenLine-Aufnahme-Sessions und Fälle mit
Hallengeräuschen.

Für Metal-spezifische Prüfungen neu bauen mit:

```sh
cargo build -p server --release --features macos-metal --bin transcription_benchmark_whisper
python3 tools/run_transcription_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-cpu/corpus.json \
  --out-dir artifacts/transcription-benchmarks/hf-librispeech-metal \
  --features macos-metal
```

Um Apple-MLX-Whisper-Modelle zu testen, `mlx-whisper` in einem ignorierten
lokalen venv installieren und den optionalen Adapter in einer Sitzung ohne
Sandbox auf Apple Silicon starten:

```sh
/opt/homebrew/bin/python3.12 -m venv artifacts/transcription-benchmarks/.venv-mlx
artifacts/transcription-benchmarks/.venv-mlx/bin/python -m pip install mlx-whisper
HF_HOME=artifacts/transcription-benchmarks/hf-cache \
  artifacts/transcription-benchmarks/.venv-mlx/bin/python tools/mlx_whisper_benchmark.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --model mlx-community/whisper-large-v3-turbo \
  --model-id mlx-whisper-large-v3-turbo \
  --out artifacts/transcription-benchmarks/mlx-whisper-large-v3-turbo/predictions.json \
  --language en \
  --prompt "Clean read English speech."
```

Danach die Vorhersagen mit `tools/transcription_benchmark.py score` bewerten.
Für wiederholbare MLX-Läufe mit mehreren Modellen den Suite-Runner verwenden:

```sh
python3 tools/run_mlx_whisper_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/mlx-expanded \
  --timeout 2400
```

Der Runner löst den Python-Pfad des venv absichtlich nicht auf. Wird der
Symlink `bin/python` aufgelöst, wird das venv umgangen, und `mlx_whisper` kann
verschwinden, obwohl das Paket installiert ist.

Um WhisperKit/Core ML zu testen, die CLI installieren und die Suite starten:

```sh
brew install whisperkit-cli
python3 tools/run_whisperkit_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/whisperkit-coreml \
  --timeout 2400
```

Die Standard-Suite umfasst `distil:large-v3`, `large-v3`, `small`, `base` und
`tiny`. Für ein genau bestimmtes lokales Modellpaket aus dem Argmax-Repo
`whisperkit-coreml` ein Modell mit Pfad übergeben:

```sh
python3 tools/run_whisperkit_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/whisperkit-local \
  --no-default-models \
  --model whisperkit-large-v3-turbo=path:/path/to/openai_whisper-large-v3-v20240930_turbo_632MB
```

Wer statt der Homebrew-CLI einen lokal gebauten Argmax-Checkout nutzt, gibt
eine Befehlsvorlage an:

```sh
python3 tools/run_whisperkit_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/whisperkit-swift-run \
  --command-template 'swift run argmax-cli transcribe --model-path {model_path} --audio-path {audio_path}'
```

Um NVIDIA-Parakeet-/Nemotron-Modelle über NeMo zu testen, eine separate,
ignorierte Python-Umgebung nutzen, weil NeMo sehr viele Abhängigkeiten hat:

```sh
/opt/homebrew/bin/python3.12 -m venv artifacts/transcription-benchmarks/.venv-nemo
artifacts/transcription-benchmarks/.venv-nemo/bin/python -m pip install -U pip wheel
artifacts/transcription-benchmarks/.venv-nemo/bin/python -m pip install 'nemo_toolkit[asr]'
python3 tools/run_parakeet_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/parakeet-nemo \
  --device auto \
  --timeout 3600
```

Die Standard-Suite für NeMo umfasst `nvidia/parakeet-unified-en-0.6b`,
`nvidia/nemotron-speech-streaming-en-0.6b` und
`nvidia/parakeet-tdt-0.6b-v2`. Der Adapter bewertet derzeit für alle drei
Modelle denselben Offline-Korpusweg und speichert die Kontextparameter für das
Streaming, die bei späteren, streamingspezifischen Aufnahmen verwendet werden
sollen. So bleibt der Vergleich fair, bis wir Live-Benchmark-Fixtures mit
Chunks ergänzen.

Für Moonshine das ONNX-Backend bevorzugen, wenn es verfügbar ist, weil Useful
Sensors ONNX für Anwendungen auf dem Gerät empfiehlt. Der Runner unterstützt
für schnelle lokale Prüfungen auch ein Transformers-Backend:

```sh
/opt/homebrew/bin/python3.12 -m venv artifacts/transcription-benchmarks/.venv-moonshine
artifacts/transcription-benchmarks/.venv-moonshine/bin/python -m pip install -U pip wheel
artifacts/transcription-benchmarks/.venv-moonshine/bin/python -m pip install \
  'useful-moonshine-onnx @ git+https://github.com/moonshine-ai/moonshine.git#subdirectory=moonshine-onnx'
python3 tools/run_moonshine_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/moonshine-onnx \
  --backend onnx \
  --mode offline \
  --mode chunked \
  --chunk-ms 2000
```

Scheitert die Installation des ONNX-Pakets an Git LFS, Transformers verwenden:

```sh
artifacts/transcription-benchmarks/.venv-moonshine/bin/python -m pip install \
  transformers torch soundfile
python3 tools/run_moonshine_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/moonshine-transformers \
  --backend transformers \
  --mode offline \
  --mode chunked \
  --mode rolling-buffer \
  --chunk-ms 2000 \
  --window-ms 8000 \
  --step-ms 1000 \
  --commit-lag-ms 1500 \
  --min-stable-passes 2
```

Der Modus `offline` transkribiert jedes Benchmark-WAV als ein Segment. Der
Modus `chunked` teilt jedes WAV in aufeinanderfolgende Stücke, transkribiert
jedes Stück einzeln und fügt die Teiltranskripte für die Bewertung zusammen.
Das ist näher an einer Live-Zuspielung als die Transkription ganzer Dateien,
entspricht aber noch nicht dem Server-Weg von GreenLine: Es spielt weder die
Opus-Dekodierung noch die VAD-Nachlaufzeit, den Bereinigungszustand,
mitgeführten Kontext, das Timing von Teil- und Endtranskripten oder die
Finalisierung auf dem Server nach.

Der Modus `rolling-buffer` ist das erste Live-Replay-Werkzeug für GreenLine. Er
erwartet dieselben verarbeiteten Mono-WAVs, die GreenLine-Aufnahme-Sessions
erzeugen. Diese WAVs werden nach Opus-Dekodierung und serverseitiger
Bereinigung abgegriffen, also genau dort, wo auch die Live-Transkription ihr
PCM bekommt. Das Replay tastet 20-ms-Frames mit RMS-VAD ab, wendet eine
Nachlaufzeit an, plant alle `--step-ms` gleitende Transkriptionsfenster, hält
für Teil-Jobs nur die letzten `--window-ms` Audio, gibt nach
`--min-stable-passes` stabile Teilergebnisse aus, lässt die Wörter der letzten
`--commit-lag-ms` unbestätigt und führt standardmäßig am VAD-Endpunkt bzw.
beim Loslassen der Sprechtaste einen letzten Durchlauf aus.

Das gleitende Replay erfasst End-WER/CER, über die Zeit präfixbewertete
Teil-WER, Latenz bis zum ersten Token, Finalisierungslatenz,
Ausgabeverzögerung, veraltete Jobs, verworfene Jobs, Warteschlangenverzögerung
und einen Flacker-Anteil für überarbeitete Teilwörter. Das übernimmt dieselbe
Aufteilung in Qualität/Latenz/Stabilität wie die Bewertung im Stil von
[SimulStreaming](https://github.com/ufal/SimulStreaming), ohne LAAL/DAL
umzusetzen, solange wir keine Wort-Zeitstempel von der Kandidaten-Runtime
haben. Nativ streamende Modelle im Stil von Parakeet/Nemotron sollten an
dieselben Benchmark-Ausgaben angeschlossen werden, ihr Adapter sollte aber
echten Streaming-Zustand füttern, statt wiederholt überlappende WAV-Fenster zu
dekodieren.

Nützliche Durchläufe mit Rolling-Buffer:

```sh
python3 tools/run_moonshine_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/moonshine-rolling-8s \
  --backend transformers \
  --no-default-models \
  --model moonshine-tiny-transformers=UsefulSensors/moonshine-tiny \
  --mode rolling-buffer \
  --window-ms 8000 \
  --step-ms 1000 \
  --commit-lag-ms 1500 \
  --min-stable-passes 2

python3 tools/run_moonshine_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/moonshine-rolling-12s \
  --backend transformers \
  --no-default-models \
  --model moonshine-tiny-transformers=UsefulSensors/moonshine-tiny \
  --mode rolling-buffer \
  --window-ms 12000 \
  --step-ms 2000 \
  --commit-lag-ms 2000 \
  --min-stable-passes 2
```

### Bewertungsmatrix

Diese Tabelle nur mit gemessenen lokalen Läufen füllen. Das erste Abnahmeziel
ist ein ausgefüllter Vergleich für GreenLine-Aufnahmen und mindestens ein
Online-Smoke-Korpus.

| Modell/Runtime | Modus | Bereinigung | WER | CER | Latenz | Durchsatz | Speicher | Hinweise |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Whisper large-v3-turbo Q8_0 | reliable | offen | offen | offen | offen | offen | offen | Aktuelle Basis mit hoher Genauigkeit. |
| Whisper large-v3-turbo Q5_0 | reliable | offen | offen | offen | offen | offen | offen | Kleinere Basis zum Vergleich des Qualitätsverlusts. |
| Distil-Whisper large-v3.5 | reliable | offen | offen | offen | offen | offen | offen | Kandidat, falls ein lokaler Adapter praktikabel ist. |
| Parakeet/Nemotron Streaming | streaming | offen | offen | offen | offen | offen | offen | Kandidat für lokale ASR mit geringer Latenz. |
| WhisperKit/Core ML | reliable | offen | offen | offen | offen | offen | offen | Kandidat, um Core ML/ANE mit MLX zu vergleichen. |
| Moonshine | streaming | offen | offen | offen | offen | offen | offen | Kandidat für Geräte mit wenig Ressourcen. |

### Aktuelles Smoke-Ergebnis unter macOS

Lokaler Lauf: saubere Hugging-Face-LibriSpeech-`test_wavs`, Modus reliable,
Prompt `Clean read English speech.`, gebaut mit `transcription-whisper` und
`macos-metal` unter macOS. Das ist eine Plausibilitätsprüfung der Runtime,
keine Empfehlung für GreenLine.

| Modell/Runtime | Backend | Modus | Bereinigung | WER | CER | Ø Latenz | Echtzeitfaktor | Ladezeit | Max. RSS | CPU-Zeit |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Whisper large-v3-turbo | CPU | reliable | keine | 3.90% | 0.28% | 4732.0 ms | 0.7x | 1602.7 ms | nicht verfügbar | 15860.0 ms |
| Whisper large-v3-turbo Q8_0 | CPU | reliable | keine | 3.90% | 0.28% | 6285.4 ms | 0.9x | 1339.1 ms | nicht verfügbar | 20230.0 ms |
| Whisper large-v3-turbo Q5_0 | CPU | reliable | keine | 3.90% | 0.28% | 4664.7 ms | 0.6x | 264.3 ms | nicht verfügbar | 14280.0 ms |
| Whisper large-v3-turbo | Metal | reliable | keine | 3.90% | 0.28% | 2215.7 ms | 0.3x | 2224.8 ms | 1781.0 MB | 1730.0 ms |
| Whisper large-v3-turbo Q8_0 | Metal | reliable | keine | 3.90% | 0.28% | 2175.2 ms | 0.3x | 567.9 ms | 1036.1 MB | 810.0 ms |
| Whisper large-v3-turbo Q5_0 | Metal | reliable | keine | 3.90% | 0.28% | 2501.4 ms | 0.3x | 332.0 ms | 724.4 MB | 640.0 ms |
| Distil-Whisper large-v3 GGML | Metal | reliable | keine | 1.30% | 0.28% | 2327.3 ms | 0.3x | nicht verfügbar | 1680.9 MB | 1180.0 ms |
| Distil-Whisper large-v3.5 GGML | Metal | reliable | keine | 1.30% | 0.28% | 2533.9 ms | 0.3x | nicht verfügbar | 1678.0 MB | 2460.0 ms |

Metal scheiterte in der eingeschränkten Codex-Sandbox mit
`ggml_metal_buffer_init: error: failed to allocate buffer, size = 7.33 MiB`,
dasselbe Binary lief außerhalb dieser Sandbox aber erfolgreich.
Metal-Benchmarks aus einem normalen Terminal oder mit uneingeschränkter lokaler
Ausführung starten, bevor die Ergebnisse für die Hardware-Dimensionierung
verwendet werden. Der CPU-RSS war nicht verfügbar, weil Live-Abfragen per `ps`
und vollständige Berichte von `/usr/bin/time -l` in der Sandbox eingeschränkt
waren.

Vergleich der Modi auf demselben Metal-Smoke-Korpus:

| Modell/Runtime | Modus | WER | Ø Latenz | Echtzeitfaktor | Max. RSS | Ladezeit |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Whisper large-v3-turbo | reliable | 3.90% | 2215.7 ms | 0.307x | 1781.0 MB | 2224.8 ms |
| Whisper large-v3-turbo | balanced | 3.90% | 2064.2 ms | 0.282x | 1796.0 MB | 1421.9 ms |
| Whisper large-v3-turbo | fast | 3.90% | 2252.5 ms | 0.308x | 1782.5 MB | 1690.4 ms |
| Whisper large-v3-turbo Q8_0 | reliable | 3.90% | 2175.2 ms | 0.291x | 1036.1 MB | 567.9 ms |
| Whisper large-v3-turbo Q8_0 | balanced | 3.90% | 2141.0 ms | 0.289x | 1047.0 MB | 851.9 ms |
| Whisper large-v3-turbo Q8_0 | fast | 3.90% | 2174.1 ms | 0.294x | 1031.8 MB | 558.0 ms |
| Whisper large-v3-turbo Q5_0 | reliable | 3.90% | 2501.4 ms | 0.340x | 724.4 MB | 332.0 ms |
| Whisper large-v3-turbo Q5_0 | balanced | 3.90% | 2372.2 ms | 0.324x | 740.2 MB | 339.8 ms |
| Whisper large-v3-turbo Q5_0 | fast | 3.90% | 2372.1 ms | 0.329x | 734.0 MB | 342.0 ms |

Auf diesem frühen Smoke-Korpus lieferten die ursprünglichen Modi und
Quantisierungen von large-v3-turbo dieselbe WER/CER. Spätere Tests mit
Distil-Whisper large-v3 GGML ergaben bessere Endgenauigkeit und Live-Latenz.
Q5_0 gilt deshalb jetzt als Fallback mit wenig Speicher und nicht mehr als
Standard.

MLX-Vergleich auf demselben Smoke-Korpus, mit `mlx-whisper` in einem lokalen
Python-3.12-venv und `HF_HOME=artifacts/transcription-benchmarks/hf-cache`.
Das sind zweite Durchläufe aus dem Cache, nachdem jedes Modell heruntergeladen
war. Die Latenz des ersten Segments enthält das Laden des MLX-Modells, weil
`mlx-whisper` das geladene Modell beim ersten Einsatz im Prozess
zwischenspeichert.

| Runtime/Modell | WER | CER | Ø Latenz | Echtzeitfaktor | Erstes Segment/Laden | Laufzeit aus Cache | Max. RSS | CPU-Zeit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| mlx-distil-whisper large-v3 | 1.30% | 0.28% | 1635.2 ms | 0.227x | 2249.5 ms | 6.89 s | 1960.1 MB | 3310.0 ms |
| mlx-whisper large-v3 | 1.30% | 0.28% | 3122.7 ms | 0.421x | 4356.6 ms | 11.10 s | 2410.3 MB | 7010.0 ms |
| mlx-whisper large-v3 8-bit | 1.30% | 0.28% | 2971.2 ms | 0.393x | 3715.5 ms | 11.22 s | 2186.8 MB | 5030.0 ms |
| mlx-whisper large-v3-turbo | 3.90% | 0.28% | 1806.6 ms | 0.250x | 2557.0 ms | 7.10 s | 1764.8 MB | 3480.0 ms |
| mlx-whisper large-v3-turbo q4 | 3.90% | 0.28% | 1753.1 ms | 0.241x | 2208.6 ms | 7.05 s | 775.0 MB | 2700.0 ms |
| mlx-distil-whisper medium.en | 3.90% | 0.28% | 938.7 ms | 0.131x | 1279.7 ms | 4.72 s | 1216.5 MB | 2610.0 ms |
| mlx-whisper small | 3.90% | 0.28% | 670.1 ms | 0.088x | 974.0 ms | 3.92 s | 859.2 MB | 2770.0 ms |
| mlx-whisper base | 5.19% | 0.85% | 350.9 ms | 0.046x | 596.1 ms | 2.69 s | 473.3 MB | 2260.0 ms |
| mlx-whisper tiny | 6.49% | 1.70% | 283.2 ms | 0.038x | 506.2 ms | 2.51 s | 374.1 MB | 2150.0 ms |

Zusätzlicher Durchlauf mit Quantisierungen von medium/small/base im selben
Cache-Setup:

| Runtime/Modell | WER | CER | Ø Latenz | Echtzeitfaktor | Erstes Segment/Laden | Laufzeit aus Cache | Max. RSS | CPU-Zeit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| mlx-whisper medium | 2.60% | 0.00% | 1875.1 ms | 0.249x | 2849.1 ms | 7.59 s | 1835.3 MB | 4460.0 ms |
| mlx-whisper medium 8-bit | 2.60% | 0.00% | 1748.9 ms | 0.231x | 2313.3 ms | 7.22 s | 1296.3 MB | 3760.0 ms |
| mlx-whisper medium q4 | 3.90% | 1.13% | 1803.9 ms | 0.221x | 2069.3 ms | 7.33 s | 961.8 MB | 3570.0 ms |
| mlx-whisper small 8-bit | 3.90% | 0.28% | 713.2 ms | 0.094x | 1080.9 ms | 4.05 s | 681.0 MB | 2760.0 ms |
| mlx-whisper small q4 | 3.90% | 0.28% | 695.3 ms | 0.094x | 1025.4 ms | 3.72 s | 583.3 MB | 2560.0 ms |
| mlx-whisper base 8-bit | 5.19% | 0.85% | 362.6 ms | 0.049x | 630.7 ms | 2.74 s | 430.0 MB | 2250.0 ms |
| mlx-whisper base q4 | 5.19% | 1.13% | 364.0 ms | 0.049x | 637.2 ms | 2.74 s | 409.1 MB | 2300.0 ms |

MLX ist weiterhin die stärkste macOS-spezifische Runtime, die bisher gefunden
wurde. Für saubere Sprache ist `mlx-community/distil-whisper-large-v3` in
diesem Satz der beste Kandidat bei Genauigkeit und Geschwindigkeit.
`mlx-community/whisper-large-v3-turbo-q4` ist der aktuelle MLX-Kandidat mit
wenig Speicher, weil er hier die Genauigkeit von turbo erreichte und dabei
weniger als die Hälfte des Spitzen-RSS brauchte. Das volle large-v3 und
large-v3 8-bit verbesserten die WER auf diesem Fixture, waren aber deutlich
langsamer als distil-large. Sie brauchen deshalb verrauschte GreenLine-Aufnahmen,
um die zusätzliche Latenz und den Speicher zu rechtfertigen. In der Mitte des
Spektrums wirkt medium 8-bit nützlich: Es behielt die Genauigkeit von medium
und sparte rund 539 MB Spitzen-RSS. Small q4 ist in diesem Durchlauf die beste
Variante der small-Klasse für wenig Ressourcen. Base q4 sparte gegenüber base
8-bit kaum Speicher und verlor Zeichengenauigkeit; es ist deshalb kein
vorrangiger Kandidat.

WhisperKit-/Core-ML-Vergleich auf demselben Smoke-Korpus, mit
`whisperkit-cli 1.0.0` und `cpuAndNeuralEngine` als Recheneinheiten für
Audio-Encoder und Text-Decoder. Das sind Läufe aus dem Cache nach Download des
Modells und Core-ML-Kompilierung:

| Runtime/Modell | WER | CER | Ø Latenz | Echtzeitfaktor | Erstes Segment/Laden | Laufzeit aus Cache | Max. RSS | CPU-Zeit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| whisperkit distil-large-v3 | 1.30% | 0.28% | 5641.9 ms | 0.760x | 6140.3 ms | 17.00 s | 112.8 MB | 3550.0 ms |
| whisperkit small | 3.90% | 0.28% | 4285.0 ms | 0.580x | 4111.3 ms | 12.99 s | 146.5 MB | 4170.0 ms |
| whisperkit base | 5.19% | 0.85% | 3508.2 ms | 0.493x | 3450.7 ms | 10.66 s | 102.7 MB | 3040.0 ms |
| whisperkit tiny | 6.49% | 1.70% | 3476.6 ms | 0.481x | 3506.6 ms | 10.53 s | 102.8 MB | 2740.0 ms |

WhisperKit ist auf diesem Rechner nicht schneller als MLX, aber der RSS des
Prozesses ist viel niedriger. Deshalb lohnt es sich, WhisperKit als möglichen
Core-ML-Fallback mit wenig Speicher zu behalten, nicht als primäre
macOS-Runtime. Die Variante openai `large-v3` lieferte über `whisperkit-cli`
für den Debug-Clip keinen Transkripttext und gilt als gescheitert, bis wir ein
Paket mit Pfad aus dem Argmax-Modell-Repo testen.

Parakeet-/NeMo-Vergleich auf demselben Smoke-Korpus, mit der lokalen Umgebung
`artifacts/transcription-benchmarks/.venv-nemo`, NeMo ASR und PyTorch MPS:

| Runtime/Modell | Gerät | WER | CER | Ø Latenz | Echtzeitfaktor | Ladezeit | Laufzeit aus Cache | Max. RSS | CPU-Zeit |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| parakeet-tdt-0.6b-v2 | mps | 2.60% | 1.13% | 811.8 ms | 0.1x | 9619.1 ms | 22.71 s | 5232.0 MB | 23130.0 ms |

Parakeet TDT V2 ist nach dem Laden des Modells schnell, brauchte aber viel mehr
Speicher und CPU-Zeit als die MLX-Whisper-Kandidaten.
`nvidia/parakeet-unified-en-0.6b` ließ sich mit dem PyPI-Paket NeMo 2.7.3 unter
macOS nicht instanziieren, weil die Modellkonfiguration
`att_chunk_context_size` enthält, das der installierte Encoder ablehnte.
Unified im Kandidatensatz behalten, aber über NeMo main/nightly oder einen
ONNX- bzw. runtimespezifischen Weg testen, bevor es in Produktentscheidungen
einfließt.

Moonshine-Vergleich auf demselben Smoke-Korpus, mit dem Transformers-Backend in
`artifacts/transcription-benchmarks/.venv-moonshine`. Die Installation des
bevorzugten Pakets `moonshine_onnx` blieb beim Klonen des Upstream-Repos in
`git-lfs filter-process` hängen. Diese Ergebnisse sind deshalb nicht die
ONNX-Werte, die wir letztlich für eine Runtime auf dem Gerät bzw. dem Server
wollen:

| Runtime/Modell | Backend | Modus | WER | CER | Ø Latenz | Echtzeitfaktor | Ladezeit | Laufzeit aus Cache | Max. RSS | CPU-Zeit |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| moonshine tiny | transformers | offline | 1.30% | 0.85% | 811.9 ms | 0.1x | 7062.4 ms | 9.94 s | 506.1 MB | 5570.0 ms |
| moonshine tiny | transformers | chunked 2000 ms | 24.68% | 12.18% | 692.6 ms | 0.1x | 5746.8 ms | 8.29 s | 523.2 MB | 4930.0 ms |
| moonshine tiny | transformers | rolling-buffer 8000/1000 ms | 5.19% | 1.13% | 2662.2 ms | 0.3x | 6439.7 ms | 15.00 s | 679.5 MB | 10620.0 ms |
| moonshine base | transformers | offline | 3.90% | 0.57% | 683.5 ms | 0.1x | 6082.0 ms | 8.59 s | 586.9 MB | 5290.0 ms |
| moonshine base | transformers | chunked 2000 ms | 28.57% | 18.41% | 713.5 ms | 0.1x | 5695.7 ms | 8.25 s | 523.2 MB | 5090.0 ms |
| moonshine base | transformers | rolling-buffer 8000/1000 ms | 3.90% | 0.57% | 3226.9 ms | 0.3x | 6674.2 ms | 16.94 s | 681.4 MB | 12390.0 ms |

Moonshine lohnt sich im Kandidatensatz, weil tiny offline auf diesem sauberen
Fixture schnell und genau war. Der naive Chunk-Modus ist viel schlechter. Genau
deshalb braucht die Benchmark-Suite einen Live-Replay-Modus für GreenLine, bevor
wir einen Streaming-Standard wählen. Kurze Stücke brauchen VAD-bewusste
Grenzen, Behandlung von Überlappung, mitgeführten Kontext und
Finalisierungsregeln; einfach alle zwei Sekunden zu schneiden, ist für
Produktionsqualität nicht repräsentativ genug.

Der erste Rolling-Buffer-Durchlauf ist viel besser als naive feste Stücke,
liegt auf sauberem LibriSpeech aber noch hinter der Offline-Transkription
ganzer Äußerungen. Er gab 16 stabile Teilergebnisse aus 26 gleitenden
Hypothesen aus, mit 45.99 % durchschnittlicher präfixbewerteter Teil-WER,
3169.4 ms durchschnittlicher Latenz bis zum ersten Token, 558.4 ms
Finalisierungslatenz, 266.4 ms durchschnittlicher Ausgabeverzögerung und
keinen veralteten oder verworfenen Jobs. Das ist die richtige Form von
Benchmark für UX-Entscheidungen in GreenLine: Endgenauigkeit, Qualität der
Teilergebnisse über die Zeit und Druck auf den Scheduler sind jetzt getrennt
sichtbar.

### Gezielter Rolling-Buffer-Durchlauf

Lokaler Lauf: saubere Hugging-Face-LibriSpeech-`test_wavs`, Modus
`rolling-buffer`, `window_ms=8000`, `step_ms=1000`, `commit_lag_ms=1500`,
`min_stable_passes=2`, letzter Durchlauf am VAD-Endpunkt bzw. beim Loslassen
der Sprechtaste, keine Bereinigung. Diese Ergebnisse bestätigen das
Replay-Werkzeug über verschiedene Runtimes hinweg; sie sind aber noch keine
Produktstandards für GreenLine, solange keine verrauschten PTT-Aufnahmen gemessen
sind.

| Runtime/Modell | Backend | End-WER | CER | Ø Teil-WER | Erstes Token | Finalisierung | Ausgabeverz. | Veraltet/verworfen | Laufzeit | Spitzen-RSS | CPU-Zeit | Hinweise |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Whisper large-v3-turbo Q8_0 | whisper-rs Metal | 3.90% | 0.28% | 51.13% | 11240.9 ms | 13498.5 ms | 8716.5 ms | 0/4 | 66.54 s | 1010.5 MB | 3.42 s | Rust-Weg im Prozess; verworfene Fenster zeigen, dass Q8 hier für Schritte von 1 s zu langsam ist. |
| Whisper large-v3-turbo Q5_0 | whisper-rs Metal | 3.90% | 0.28% | 49.90% | 7372.8 ms | 8404.6 ms | 4425.0 ms | 0/0 | 50.00 s | 725.1 MB | 2.59 s | Bestes Live-Profil mit whisper-rs in diesem gezielten Durchlauf. |
| MLX distil-whisper large-v3 | MLX/Metal | 3.90% | 0.28% | 42.95% | 5844.0 ms | 5840.2 ms | 3750.4 ms | 0/0 | 44.99 s | 831.5 MB | 7.27 s | Schnelleres Live-Timing als whisper-rs, aber gleitend ging das Offline-Ergebnis von 1.30 % WER verloren. |
| MLX distil-whisper large-v3, warm zusammengefasst | MLX/Metal | 3.90% | 0.28% | 44.80% | 5207.4 ms | 2563.7 ms | 1872.3 ms | 0/5 | 34.11 s | 1692.7 MB | 5.83 s | Neuer Lauf, bei dem der gemeinsame Replay-Helfer überholte Teilergebnisse verwirft; schneller als das ursprüngliche Replay mit Warteschlange, auf diesem Korpus aber weiter langsamer als abgestimmtes whisper-rs. |
| MLX whisper large-v3-turbo q4 | MLX/Metal | 3.90% | 0.28% | 43.90% | 6151.4 ms | 8334.0 ms | 4837.0 ms | 0/0 | 51.38 s | 775.9 MB | 5.99 s | Gutes MLX-Profil mit wenig Speicher; gleiche End-WER wie Q5/Q8. |
| MLX whisper medium 8-bit | MLX/Metal | 2.60% | 0.00% | 52.67% | 15957.1 ms | 12265.1 ms | 10755.7 ms | 0/5 | 63.36 s | 1288.9 MB | 24.73 s | Besserer Endtext, aber schlechtes Live-Timing und verworfene Fenster. |
| Distil-Whisper large-v3 GGML, Basis mit Warteschlange | whisper-rs Metal | 3.90% | 0.28% | 43.76% | 7669.0 ms | 12923.4 ms | 7531.0 ms | 0/2 | 64.08 s | 1713.4 MB | 2.66 s | Dieselbe Modellfamilie wie im MLX-Test mit distil-large-v3; offline gut, aber der ursprüngliche gleitende Weg hat Teilergebnisse überlaufen lassen. |
| Distil-Whisper large-v3 GGML, live abgestimmt | whisper-rs Metal | 3.90% | 0.28% | 58.07% | 3487.9 ms | 2360.8 ms | 668.6 ms | 0/0 | 20.14 s | 1693.8 MB | 2.76 s | Dauerhafte Zustände für Teil-/Endergebnis, Zusammenfassen überholter Teilergebnisse und Grenzen nur für Teilergebnisse (`max_tokens=32`, `audio_ctx=256`). Das ist jetzt das repräsentative Live-Profil mit whisper-rs für dieses Modell. |
| Distil-Whisper large-v3.5 GGML | whisper-rs Metal | 3.90% | 0.28% | 42.94% | 7931.4 ms | 13485.4 ms | 7952.5 ms | 0/2 | 65.59 s | 1718.7 MB | 2.46 s | Bessere Offline-WER, gleitend aber dieselbe End-WER wie turbo und viel mehr Speicher als Q5/Q8. |
| Distil-Whisper large-v3.5 | Transformers MPS | 3.90% | 0.28% | 42.88% | 12024.8 ms | 18842.7 ms | 11704.5 ms | 0/3 | 167.29 s | 2439.0 MB | 51.36 s | Echter Distil-Whisper-Checkpoint in der Nähe von turbo; auf diesem gleitenden Transformers-/MPS-Weg zu langsam. |
| WhisperKit distil-large-v3 | Core ML CLI | 3.90% | 0.28% | 48.67% | 13303.8 ms | 27255.1 ms | 15438.5 ms | 3/2 | 106.21 s | 116.3 MB | 24.27 s | Overhead durch einen CLI-Aufruf pro Fenster; nicht repräsentativ für einen optimierten Core-ML-Adapter im Prozess. |
| Parakeet TDT 0.6B V2 | NeMo MPS | 1.30% | 0.85% | 40.95% | 3745.1 ms | 895.5 ms | 717.7 ms | 0/0 | 36.96 s | 4861.2 MB | 30.02 s | Bestes Live-Timing und beste WER hier, aber zu viel Speicher für viele gleichzeitige Sprecher. |
| Moonshine tiny | Transformers | 5.19% | 1.13% | 45.99% | 3158.0 ms | 550.1 ms | 256.5 ms | 0/0 | 15.00 s | 679.5 MB | 10.62 s | Gleitend viel besser als feste 2-s-Stücke, die End-WER liegt aber hinter tiny offline. |
| Moonshine base | Transformers | 3.90% | 0.57% | 48.11% | 3194.7 ms | 657.2 ms | 307.9 ms | 0/0 | 16.94 s | 681.4 MB | 12.39 s | Gleitend erholt es sich von festen Stücken und erreicht auf diesem Korpus die Offline-WER von base. |

Das Rolling-Buffer-Replay hat das deutlichste Problem der Live-Transkription
behoben: Feste 2-s-Stücke kamen bei Moonshine tiny auf 24.68 % WER und bei base
auf 28.57 %, der gleitende Puffer brachte das auf 5.19 % bzw. 3.90 %. Das
bestätigt, dass feste Stücke die falsche Live-Strategie für GreenLine sind.

Die stärkeren Modelle der Whisper-Familie gewannen auf sauber gelesener Sprache
durch das Gleiten keine Endgenauigkeit; sie bezahlten vor allem die Kosten
wiederholter Fenster, um Teilergebnisse zu erzeugen. Das nützliche Signal ist
das Live-Verhalten. Der abgestimmte whisper-rs-Weg mit Distil large-v3 schlägt
jetzt den aufgewärmten MLX-Lauf bei durchschnittlicher Latenz, erstem Token,
Finalisierung und Ausgabeverzögerung, bei gleicher End-WER/CER. Der Preis ist
eine schlechtere präfixbewertete Teil-WER und mehr Flackern. Das ist zu
erwarten, weil der Teil-Durchlauf absichtlich einen kürzeren Audiokontext und
ein begrenztes Token-Budget nutzt. Q8_0, MLX medium 8-bit, nicht abgestimmtes
Distil GGML/Metal, Distil-Whisper large-v3.5 auf Transformers/MPS und die
WhisperKit-CLI zeigen weiterhin Druck auf den Scheduler. Parakeet hatte im
breiteren Durchlauf das beste Verhältnis von WER und Latenz, aber einen Prozess
von 4.9 GB. Es braucht daher einen echten Streaming-Adapter und einen
Speichertest mit mehreren Sprechern, bevor es empfohlen werden kann.

#### Neuabstimmung von whisper-rs

Nach der Abstimmung des gleitenden Replay-Wegs in Rust wurden alle lokal
installierten whisper-rs-GGML-Modelle mit demselben sauberen
LibriSpeech-Korpus erneut gemessen. Einstellungen für gleitend/live:
`window_ms=8000`, `step_ms=1000`, `commit_lag_ms=1500`,
`min_stable_passes=2`, letzter Durchlauf am Endpunkt, für Teilergebnisse
`max_tokens=32` und `audio_ctx=256`, Zusammenfassen überholter Teilergebnisse
aktiv.

| Modell | WER gleitend | Teil-WER | Erstes Token | Finalisierung | Ausgabeverz. | Ø Rechenzeit | Veraltet/verworfen | Laufzeit | RSS | CPU | Laden |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Whisper large-v3-turbo | 3.90% | 52.28% | 3454.1 ms | 1918.4 ms | 752.9 ms | 7036.9 ms | 0/0 | 23.80 s | 1832.1 MB | 5.11 s | 1770.9 ms |
| Whisper large-v3-turbo Q8_0 | 3.90% | 54.38% | 3561.7 ms | 2290.2 ms | 901.4 ms | 8006.0 ms | 0/0 | 24.79 s | 1091.7 MB | 4.06 s | 475.9 ms |
| Whisper large-v3-turbo Q5_0 | 3.90% | 50.04% | 3544.5 ms | 2011.7 ms | 694.9 ms | 6426.2 ms | 0/0 | 20.25 s | 793.7 MB | 3.56 s | 352.4 ms |
| Distil-Whisper large-v3 GGML | 3.90% | 58.07% | 3229.2 ms | 1118.7 ms | 313.6 ms | 2824.5 ms | 0/0 | 10.17 s | 1732.7 MB | 2.20 s | 1265.1 ms |
| Distil-Whisper large-v3.5 GGML | 3.90% | 53.82% | 3370.8 ms | 1911.2 ms | 484.3 ms | 4020.0 ms | 0/0 | 13.70 s | 1709.5 MB | 2.09 s | 876.5 ms |

Dieselben Modelle wurden auch im Offline-Modus reliable erneut gemessen, um die
Qualität des Endtranskripts vom Verhalten der gleitenden Teilergebnisse zu
trennen.

| Modell | Offline-WER | CER | Ø Latenz | RTF | Laufzeit | RSS | CPU | Laden |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Whisper large-v3-turbo | 3.90% | 0.28% | 2230.8 ms | 0.30x | 8.70 s | 1785.5 MB | 1.59 s | 1811.5 ms |
| Whisper large-v3-turbo Q8_0 | 3.90% | 0.28% | 2130.1 ms | 0.29x | 7.18 s | 1055.6 MB | 0.77 s | 483.6 ms |
| Whisper large-v3-turbo Q5_0 | 3.90% | 0.28% | 2238.4 ms | 0.30x | 7.17 s | 724.0 MB | 0.64 s | 343.9 ms |
| Distil-Whisper large-v3 GGML | 1.30% | 0.28% | 1967.2 ms | 0.27x | 7.15 s | 1674.3 MB | 1.32 s | 1183.5 ms |
| Distil-Whisper large-v3.5 GGML | 1.30% | 0.28% | 2072.5 ms | 0.28x | 7.15 s | 1674.1 MB | 1.06 s | 844.4 ms |

Aktuelle Empfehlung aus den verfügbaren whisper-rs-Modellen: Distil-Whisper
large-v3 GGML als Live-/Standardkandidat mit Vorrang auf Genauigkeit
verwenden, wenn der Speicher reicht. Es hat in diesem lokalen Durchlauf die
beste gleitende Latenz und die beste Offline-WER. Whisper large-v3-turbo Q5_0
als Option mit wenig Speicher behalten: Es ist auf diesem Korpus weniger
genau, braucht aber weniger als die Hälfte des Speichers der Distil-Modelle und
lädt am schnellsten.

### Hinweise zur Abnahme

Die Segment-Einstellungen unabhängig voneinander messen: `fast`, `balanced`,
`reliable`, Stücklänge, Überlappung, VAD-Schwelle, Verhalten von Prompt und
Kontext sowie Finalisierungsverzögerung. Die Bereinigungsvarianten unabhängig
voneinander messen: roh verarbeitete Annahme, eingebaute Bereinigung,
WebRTC/RNNoise/DeepFilterNet, wo verfügbar, und Normalisierung an/aus.

Der Modellkatalog sollte Standardwerte nicht auf Vermutungen hin ändern.
Modelle im System-Modellmanager erst hinzufügen oder empfehlen, wenn
Benchmark-Berichte einen klaren Vorteil bei Qualität, Latenz oder Ressourcen für
die Einsatzfälle von GreenLine zeigen.

## English

GreenLine transcription should be selected from measured behavior on real
intercom audio, not model reputation alone. The benchmark harness keeps the
first version simple: validate curated mono WAV corpora, run or import model
predictions, score WER/CER plus latency, and write repeatable JSON and Markdown
reports.

### Starter Audio

Use public samples only as a bootstrap. They help validate the harness and catch
obvious model/runtime problems, but they do not replace GreenLine captures from
sports comms, referees, operators, venue noise, mobile clients, and actual
cleanup pipelines.

| Corpus | Use | Notes |
| --- | --- | --- |
| LibriSpeech dummy | Tiny CI smoke fixture | Very small, clean English clips with transcripts. |
| LibriSpeech ASR | Clean baseline | Good for sanity checks, not representative of intercom audio. |
| Hugging Face LibriSpeech test_wavs | Small downloadable smoke fixture | The suite runner can download three clean WAVs plus transcripts for local ASR checks. |
| MUSAN | Noise overlay source | Mix with speech to create repeatable crowd/music/noise cases. |
| Common Voice Spontaneous English | More natural speech | Useful for hesitations and less scripted delivery. |
| AMI Meeting Corpus | Overlapping multi-speaker speech | Useful for talk-over and room-mic stress cases. |

Do not commit raw benchmark audio unless it is explicitly sanitized and
approved. Keep local corpora under an ignored artifact directory or an external
storage location.

### Corpus Format

The v1 corpus is a JSON file next to its audio folder. Each segment points to a
mono WAV and carries enough metadata to reproduce the ASR result.

```json
{
  "version": 1,
  "name": "redline-local-smoke",
  "segments": [
    {
      "id": "iphone-operator-clean-001",
      "audio": "audio/iphone-operator-clean-001.wav",
      "expected_text": "Ref one check, clock is stopped at twelve seconds.",
      "device": { "kind": "mobile", "name": "iPhone 13" },
      "route": { "channel": "referees", "role": "operator" },
      "noise": { "kind": "venue", "snr_db": 12 },
      "cleanup": { "pipeline": "deepfilternet+normalization" },
      "codec": "opus",
      "gain": { "rms_dbfs": -23.4, "peak_dbfs": -6.2 },
      "vad": { "enabled": true, "threshold": 0.02 },
      "segment": {
        "mode": "reliable",
        "chunk_ms": 18000,
        "overlap_ms": 1600,
        "prompt": "Sports officiating intercom."
      }
    }
  ]
}
```

GreenLine recording sessions already produce per-client mono WAV files named
`user-<id>.wav` plus `metadata.jsonl`. The `capture` subcommand turns those
sessions into this corpus format when given ground-truth transcripts and the
cleanup/segmentation settings used for the test case.

### Running The Harness

Validate a corpus:

```sh
python3 tools/transcription_benchmark.py validate path/to/corpus.json
```

Convert an existing GreenLine recording session into a corpus:

```sh
python3 tools/transcription_benchmark.py capture intercom-recordings/session-123 \
  --transcripts path/to/session-123-transcripts.json \
  --out artifacts/transcription-benchmarks/session-123/corpus.json \
  --device-kind mobile \
  --device-name "iPhone 13" \
  --noise-kind venue \
  --cleanup-pipeline deepfilternet+normalization \
  --mode reliable \
  --chunk-ms 18000 \
  --overlap-ms 1600 \
  --prompt "Sports officiating intercom."
```

Transcript maps can key entries by `user-1`, `1`, or the generated segment id
`session-123-user-1`:

```json
{
  "users": {
    "user-1": {
      "text": "Ref one check, clock is stopped at twelve seconds.",
      "notes": "iPhone operator, venue noise under scoreboard music."
    }
  }
}
```

Score deterministic predictions:

```sh
python3 tools/transcription_benchmark.py score path/to/corpus.json \
  --predictions path/to/predictions.json \
  --model-id whisper-large-v3-turbo-q8_0 \
  --out-json artifacts/transcription-benchmarks/q8.json \
  --out-md artifacts/transcription-benchmarks/q8.md
```

Prediction files can be either a segment map or a segment list:

```json
{
  "model_id": "fixture-model",
  "segments": {
    "iphone-operator-clean-001": {
      "text": "ref one check clock is stopped at twelve seconds",
      "latency_ms": 842.5
    }
  }
}
```

Run a local adapter command that prints the transcript for one audio file to
stdout:

```sh
python3 tools/transcription_benchmark.py run path/to/corpus.json \
  --model-id whisper-large-v3-turbo-q8_0 \
  --model-path intercom-models/ggml-large-v3-turbo-q8_0.bin \
  --command-template 'tools/asr-adapters/whisper_stdout.sh --model {model_path} --audio {audio}' \
  --out-json artifacts/transcription-benchmarks/q8.json \
  --out-md artifacts/transcription-benchmarks/q8.md
```

The command template is split without a shell and supports `{audio}`,
`{audio_path}`, `{segment_id}`, `{model_id}`, and `{model_path}` placeholders.

Run the macOS Whisper/Metal suite against every installed manifest transcription
model:

```sh
python3 tools/run_transcription_benchmarks.py \
  --build-adapter \
  --download-librispeech-smoke-corpus \
  --out-dir artifacts/transcription-benchmarks/hf-librispeech-cpu \
  --features transcription-whisper \
  --prompt "Clean read English speech."
```

That command builds `server/src/bin/transcription_benchmark_whisper.rs`, downloads
a small curated LibriSpeech WAV/transcript smoke corpus from Hugging Face, runs
each installed Whisper model once with the model loaded for the whole corpus,
and writes per-model reports plus `summary.md`. Use this only as a clean macOS
performance smoke test; real recommendations still require GreenLine recording
sessions and noisy venue cases.

For Metal-specific checks, rebuild with:

```sh
cargo build -p server --release --features macos-metal --bin transcription_benchmark_whisper
python3 tools/run_transcription_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-cpu/corpus.json \
  --out-dir artifacts/transcription-benchmarks/hf-librispeech-metal \
  --features macos-metal
```

To test Apple MLX Whisper models, install `mlx-whisper` in an ignored local
venv and run the optional adapter from a non-sandboxed Apple Silicon session:

```sh
/opt/homebrew/bin/python3.12 -m venv artifacts/transcription-benchmarks/.venv-mlx
artifacts/transcription-benchmarks/.venv-mlx/bin/python -m pip install mlx-whisper
HF_HOME=artifacts/transcription-benchmarks/hf-cache \
  artifacts/transcription-benchmarks/.venv-mlx/bin/python tools/mlx_whisper_benchmark.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --model mlx-community/whisper-large-v3-turbo \
  --model-id mlx-whisper-large-v3-turbo \
  --out artifacts/transcription-benchmarks/mlx-whisper-large-v3-turbo/predictions.json \
  --language en \
  --prompt "Clean read English speech."
```

Then score the predictions with `tools/transcription_benchmark.py score`.
For repeatable multi-model MLX runs, use the suite runner:

```sh
python3 tools/run_mlx_whisper_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/mlx-expanded \
  --timeout 2400
```

The runner keeps the venv Python path unresolved on purpose. Resolving the
`bin/python` symlink bypasses the venv and can make `mlx_whisper` disappear
even when the package is installed.

To test WhisperKit/Core ML, install the CLI and run the suite:

```sh
brew install whisperkit-cli
python3 tools/run_whisperkit_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/whisperkit-coreml \
  --timeout 2400
```

The default suite covers `distil:large-v3`, `large-v3`, `small`, `base`, and
`tiny`. For an exact local model package downloaded from the Argmax
`whisperkit-coreml` repo, pass a path-backed model:

```sh
python3 tools/run_whisperkit_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/whisperkit-local \
  --no-default-models \
  --model whisperkit-large-v3-turbo=path:/path/to/openai_whisper-large-v3-v20240930_turbo_632MB
```

If using a locally built Argmax checkout instead of the Homebrew CLI, provide a
command template:

```sh
python3 tools/run_whisperkit_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/whisperkit-swift-run \
  --command-template 'swift run argmax-cli transcribe --model-path {model_path} --audio-path {audio_path}'
```

To test NVIDIA Parakeet/Nemotron models through NeMo, use a separate ignored
Python environment because NeMo has a large dependency stack:

```sh
/opt/homebrew/bin/python3.12 -m venv artifacts/transcription-benchmarks/.venv-nemo
artifacts/transcription-benchmarks/.venv-nemo/bin/python -m pip install -U pip wheel
artifacts/transcription-benchmarks/.venv-nemo/bin/python -m pip install 'nemo_toolkit[asr]'
python3 tools/run_parakeet_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/parakeet-nemo \
  --device auto \
  --timeout 3600
```

The default NeMo suite covers `nvidia/parakeet-unified-en-0.6b`,
`nvidia/nemotron-speech-streaming-en-0.6b`, and
`nvidia/parakeet-tdt-0.6b-v2`. The adapter currently scores the same offline
corpus path for all three models and records the streaming context parameters
that should be used for later streaming-specific captures. This keeps the
comparison apples-to-apples until we add live chunked benchmark fixtures.

To test Moonshine, prefer the ONNX backend when it is available because Useful
Sensors recommends ONNX for on-device applications. The runner also supports a
Transformers backend for quick local checks:

```sh
/opt/homebrew/bin/python3.12 -m venv artifacts/transcription-benchmarks/.venv-moonshine
artifacts/transcription-benchmarks/.venv-moonshine/bin/python -m pip install -U pip wheel
artifacts/transcription-benchmarks/.venv-moonshine/bin/python -m pip install \
  'useful-moonshine-onnx @ git+https://github.com/moonshine-ai/moonshine.git#subdirectory=moonshine-onnx'
python3 tools/run_moonshine_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/moonshine-onnx \
  --backend onnx \
  --mode offline \
  --mode chunked \
  --chunk-ms 2000
```

If the ONNX package install is blocked by Git LFS, use Transformers:

```sh
artifacts/transcription-benchmarks/.venv-moonshine/bin/python -m pip install \
  transformers torch soundfile
python3 tools/run_moonshine_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/moonshine-transformers \
  --backend transformers \
  --mode offline \
  --mode chunked \
  --mode rolling-buffer \
  --chunk-ms 2000 \
  --window-ms 8000 \
  --step-ms 1000 \
  --commit-lag-ms 1500 \
  --min-stable-passes 2
```

`offline` mode transcribes each benchmark WAV as one segment. `chunked` mode
splits each WAV into sequential chunks and transcribes each chunk independently,
then concatenates the chunk transcripts for scoring. This is closer to a live
feed than whole-file transcription, but it is not yet the same as GreenLine's
server path because it does not replay Opus decode, VAD hangover, cleanup
state, context carry, partial/final transcript timing, or server-side
finalization.

`rolling-buffer` mode is the first GreenLine live replay harness. It expects the
same processed mono WAVs produced by GreenLine recording sessions; those WAVs are
tapped after Opus decode and server-side cleanup, which is also where live
transcription receives PCM. The replay scans 20 ms frames with RMS VAD, applies
hangover, schedules rolling transcription windows every `--step-ms`, keeps only
the most recent `--window-ms` of audio for partial jobs, emits stable partials
after `--min-stable-passes`, keeps the last `--commit-lag-ms` worth of words
uncommitted, and runs a final pass on VAD endpoint/talk release by default.

The rolling replay records final WER/CER, prefix-scored partial WER over time,
first-token latency, finalization latency, emission lag, stale jobs, dropped
jobs, queue delay, and a flicker ratio for revised partial words. This borrows
the same quality/latency/stability split used by
[SimulStreaming](https://github.com/ufal/SimulStreaming)-style evaluation
without trying to implement LAAL/DAL until we have word timestamps from the
candidate runtime. Parakeet/Nemotron-style native streaming models should plug
into the same benchmark outputs, but their adapter should feed true streaming
state instead of repeatedly decoding overlapping WAV windows.

Useful rolling-buffer sweeps:

```sh
python3 tools/run_moonshine_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/moonshine-rolling-8s \
  --backend transformers \
  --no-default-models \
  --model moonshine-tiny-transformers=UsefulSensors/moonshine-tiny \
  --mode rolling-buffer \
  --window-ms 8000 \
  --step-ms 1000 \
  --commit-lag-ms 1500 \
  --min-stable-passes 2

python3 tools/run_moonshine_benchmarks.py \
  --corpus artifacts/transcription-benchmarks/hf-librispeech-metal/corpus.json \
  --out-dir artifacts/transcription-benchmarks/moonshine-rolling-12s \
  --backend transformers \
  --no-default-models \
  --model moonshine-tiny-transformers=UsefulSensors/moonshine-tiny \
  --mode rolling-buffer \
  --window-ms 12000 \
  --step-ms 2000 \
  --commit-lag-ms 2000 \
  --min-stable-passes 2
```

### Evaluation Matrix

Fill this table only from measured local runs. The first acceptance target is a
populated comparison for GreenLine captures and at least one online smoke corpus.

| Model/runtime | Mode | Cleanup | WER | CER | Latency | Throughput | Memory | Notes |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Whisper large-v3-turbo Q8_0 | reliable | TBD | TBD | TBD | TBD | TBD | TBD | Current high-accuracy baseline. |
| Whisper large-v3-turbo Q5_0 | reliable | TBD | TBD | TBD | TBD | TBD | TBD | Smaller baseline to compare quality loss. |
| Distil-Whisper large-v3.5 | reliable | TBD | TBD | TBD | TBD | TBD | TBD | Candidate if local adapter is practical. |
| Parakeet/Nemotron streaming | streaming | TBD | TBD | TBD | TBD | TBD | TBD | Candidate for low-latency local ASR. |
| WhisperKit/Core ML | reliable | TBD | TBD | TBD | TBD | TBD | TBD | Candidate to compare Core ML/ANE against MLX. |
| Moonshine | streaming | TBD | TBD | TBD | TBD | TBD | TBD | Candidate for low-resource devices. |

### Current macOS Smoke Result

Local run: clean Hugging Face LibriSpeech `test_wavs`, reliable mode, prompt
`Clean read English speech.`, built with `transcription-whisper` and
`macos-metal` on macOS. This is a runtime sanity check, not a GreenLine
recommendation.

| Model/runtime | Backend | Mode | Cleanup | WER | CER | Avg latency | Real-time factor | Load time | Max RSS | CPU time |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Whisper large-v3-turbo | CPU | reliable | none | 3.90% | 0.28% | 4732.0 ms | 0.7x | 1602.7 ms | unavailable | 15860.0 ms |
| Whisper large-v3-turbo Q8_0 | CPU | reliable | none | 3.90% | 0.28% | 6285.4 ms | 0.9x | 1339.1 ms | unavailable | 20230.0 ms |
| Whisper large-v3-turbo Q5_0 | CPU | reliable | none | 3.90% | 0.28% | 4664.7 ms | 0.6x | 264.3 ms | unavailable | 14280.0 ms |
| Whisper large-v3-turbo | Metal | reliable | none | 3.90% | 0.28% | 2215.7 ms | 0.3x | 2224.8 ms | 1781.0 MB | 1730.0 ms |
| Whisper large-v3-turbo Q8_0 | Metal | reliable | none | 3.90% | 0.28% | 2175.2 ms | 0.3x | 567.9 ms | 1036.1 MB | 810.0 ms |
| Whisper large-v3-turbo Q5_0 | Metal | reliable | none | 3.90% | 0.28% | 2501.4 ms | 0.3x | 332.0 ms | 724.4 MB | 640.0 ms |
| Distil-Whisper large-v3 GGML | Metal | reliable | none | 1.30% | 0.28% | 2327.3 ms | 0.3x | unavailable | 1680.9 MB | 1180.0 ms |
| Distil-Whisper large-v3.5 GGML | Metal | reliable | none | 1.30% | 0.28% | 2533.9 ms | 0.3x | unavailable | 1678.0 MB | 2460.0 ms |

Metal failed inside the restricted Codex sandbox with
`ggml_metal_buffer_init: error: failed to allocate buffer, size = 7.33 MiB`, but
the same binary succeeded when run outside that sandbox. Run Metal benchmarks
from a normal terminal or with unrestricted local execution before using results
for hardware sizing. CPU RSS was unavailable because live `ps` sampling and full
`/usr/bin/time -l` reporting were restricted in the sandbox.

Mode comparison on the same Metal smoke corpus:

| Model/runtime | Mode | WER | Avg latency | Real-time factor | Max RSS | Load time |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Whisper large-v3-turbo | reliable | 3.90% | 2215.7 ms | 0.307x | 1781.0 MB | 2224.8 ms |
| Whisper large-v3-turbo | balanced | 3.90% | 2064.2 ms | 0.282x | 1796.0 MB | 1421.9 ms |
| Whisper large-v3-turbo | fast | 3.90% | 2252.5 ms | 0.308x | 1782.5 MB | 1690.4 ms |
| Whisper large-v3-turbo Q8_0 | reliable | 3.90% | 2175.2 ms | 0.291x | 1036.1 MB | 567.9 ms |
| Whisper large-v3-turbo Q8_0 | balanced | 3.90% | 2141.0 ms | 0.289x | 1047.0 MB | 851.9 ms |
| Whisper large-v3-turbo Q8_0 | fast | 3.90% | 2174.1 ms | 0.294x | 1031.8 MB | 558.0 ms |
| Whisper large-v3-turbo Q5_0 | reliable | 3.90% | 2501.4 ms | 0.340x | 724.4 MB | 332.0 ms |
| Whisper large-v3-turbo Q5_0 | balanced | 3.90% | 2372.2 ms | 0.324x | 740.2 MB | 339.8 ms |
| Whisper large-v3-turbo Q5_0 | fast | 3.90% | 2372.1 ms | 0.329x | 734.0 MB | 342.0 ms |

On this early smoke corpus, the original large-v3-turbo modes and quantizations
produced the same WER/CER. Later retesting with Distil-Whisper large-v3 GGML
found better final accuracy and live latency, so Q5_0 is now treated as the
low-memory fallback rather than the default.

MLX comparison on the same smoke corpus, using `mlx-whisper` in a local Python
3.12 venv with `HF_HOME=artifacts/transcription-benchmarks/hf-cache`. These are
second-pass cached runs after every model was downloaded. The first segment
latency includes MLX model load because `mlx-whisper` caches the loaded model
inside the process on first use.

| Runtime/model | WER | CER | Avg latency | Real-time factor | First segment/load | Cached wall time | Max RSS | CPU time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| mlx-distil-whisper large-v3 | 1.30% | 0.28% | 1635.2 ms | 0.227x | 2249.5 ms | 6.89 s | 1960.1 MB | 3310.0 ms |
| mlx-whisper large-v3 | 1.30% | 0.28% | 3122.7 ms | 0.421x | 4356.6 ms | 11.10 s | 2410.3 MB | 7010.0 ms |
| mlx-whisper large-v3 8-bit | 1.30% | 0.28% | 2971.2 ms | 0.393x | 3715.5 ms | 11.22 s | 2186.8 MB | 5030.0 ms |
| mlx-whisper large-v3-turbo | 3.90% | 0.28% | 1806.6 ms | 0.250x | 2557.0 ms | 7.10 s | 1764.8 MB | 3480.0 ms |
| mlx-whisper large-v3-turbo q4 | 3.90% | 0.28% | 1753.1 ms | 0.241x | 2208.6 ms | 7.05 s | 775.0 MB | 2700.0 ms |
| mlx-distil-whisper medium.en | 3.90% | 0.28% | 938.7 ms | 0.131x | 1279.7 ms | 4.72 s | 1216.5 MB | 2610.0 ms |
| mlx-whisper small | 3.90% | 0.28% | 670.1 ms | 0.088x | 974.0 ms | 3.92 s | 859.2 MB | 2770.0 ms |
| mlx-whisper base | 5.19% | 0.85% | 350.9 ms | 0.046x | 596.1 ms | 2.69 s | 473.3 MB | 2260.0 ms |
| mlx-whisper tiny | 6.49% | 1.70% | 283.2 ms | 0.038x | 506.2 ms | 2.51 s | 374.1 MB | 2150.0 ms |

Additional medium/small/base quantization pass on the same cached setup:

| Runtime/model | WER | CER | Avg latency | Real-time factor | First segment/load | Cached wall time | Max RSS | CPU time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| mlx-whisper medium | 2.60% | 0.00% | 1875.1 ms | 0.249x | 2849.1 ms | 7.59 s | 1835.3 MB | 4460.0 ms |
| mlx-whisper medium 8-bit | 2.60% | 0.00% | 1748.9 ms | 0.231x | 2313.3 ms | 7.22 s | 1296.3 MB | 3760.0 ms |
| mlx-whisper medium q4 | 3.90% | 1.13% | 1803.9 ms | 0.221x | 2069.3 ms | 7.33 s | 961.8 MB | 3570.0 ms |
| mlx-whisper small 8-bit | 3.90% | 0.28% | 713.2 ms | 0.094x | 1080.9 ms | 4.05 s | 681.0 MB | 2760.0 ms |
| mlx-whisper small q4 | 3.90% | 0.28% | 695.3 ms | 0.094x | 1025.4 ms | 3.72 s | 583.3 MB | 2560.0 ms |
| mlx-whisper base 8-bit | 5.19% | 0.85% | 362.6 ms | 0.049x | 630.7 ms | 2.74 s | 430.0 MB | 2250.0 ms |
| mlx-whisper base q4 | 5.19% | 1.13% | 364.0 ms | 0.049x | 637.2 ms | 2.74 s | 409.1 MB | 2300.0 ms |

MLX is still the strongest macOS-specific runtime found so far. For clean
speech, `mlx-community/distil-whisper-large-v3` is the best accuracy/speed
candidate in this set. `mlx-community/whisper-large-v3-turbo-q4` is the current
low-memory MLX candidate because it matched turbo accuracy here while using less
than half the peak RSS. Full large-v3 and large-v3 8-bit improved WER on this
fixture, but they were materially slower than distil-large, so they need noisy
GreenLine captures to justify the extra latency and memory. In the middle of the
range, medium 8-bit looks useful: it preserved medium accuracy while cutting
roughly 539 MB from peak RSS. Small q4 is the best low-resource small-class
variant in this pass. Base q4 saved very little memory over base 8-bit and lost
character accuracy, so it is not a priority candidate.

WhisperKit/Core ML comparison on the same smoke corpus, using
`whisperkit-cli 1.0.0` with `cpuAndNeuralEngine` for both audio encoder and text
decoder compute units. These are cached runs after model download and Core ML
compilation:

| Runtime/model | WER | CER | Avg latency | Real-time factor | First segment/load | Cached wall time | Max RSS | CPU time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| whisperkit distil-large-v3 | 1.30% | 0.28% | 5641.9 ms | 0.760x | 6140.3 ms | 17.00 s | 112.8 MB | 3550.0 ms |
| whisperkit small | 3.90% | 0.28% | 4285.0 ms | 0.580x | 4111.3 ms | 12.99 s | 146.5 MB | 4170.0 ms |
| whisperkit base | 5.19% | 0.85% | 3508.2 ms | 0.493x | 3450.7 ms | 10.66 s | 102.7 MB | 3040.0 ms |
| whisperkit tiny | 6.49% | 1.70% | 3476.6 ms | 0.481x | 3506.6 ms | 10.53 s | 102.8 MB | 2740.0 ms |

WhisperKit is not faster than MLX on this machine, but its process RSS is much
lower. That makes it worth keeping as a potential low-memory Core ML fallback,
not the primary macOS runtime. The openai `large-v3` variant returned no
transcript text from `whisperkit-cli` for the debug clip and is marked failed
until we test a path-backed package from the Argmax model repo.

Parakeet/NeMo comparison on the same smoke corpus, using the local
`artifacts/transcription-benchmarks/.venv-nemo` environment with NeMo ASR and
PyTorch MPS:

| Runtime/model | Device | WER | CER | Avg latency | Real-time factor | Load time | Cached wall time | Max RSS | CPU time |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| parakeet-tdt-0.6b-v2 | mps | 2.60% | 1.13% | 811.8 ms | 0.1x | 9619.1 ms | 22.71 s | 5232.0 MB | 23130.0 ms |

Parakeet TDT V2 is fast after the model is loaded, but it used far more memory
and CPU time than the MLX Whisper candidates. `nvidia/parakeet-unified-en-0.6b`
did not instantiate with the PyPI NeMo 2.7.3 package on macOS because the model
config contains `att_chunk_context_size`, which the installed encoder rejected.
Keep Unified in the candidate set, but test it through NeMo main/nightly or an
ONNX/runtime-specific path before using it for product decisions.

Moonshine comparison on the same smoke corpus, using the Transformers backend
in `artifacts/transcription-benchmarks/.venv-moonshine`. The preferred
`moonshine_onnx` package install stalled in `git-lfs filter-process` while
cloning the upstream repository, so these results are not the ONNX numbers we
ultimately want for an on-device/server runtime:

| Runtime/model | Backend | Mode | WER | CER | Avg latency | Real-time factor | Load time | Cached wall time | Max RSS | CPU time |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| moonshine tiny | transformers | offline | 1.30% | 0.85% | 811.9 ms | 0.1x | 7062.4 ms | 9.94 s | 506.1 MB | 5570.0 ms |
| moonshine tiny | transformers | chunked 2000 ms | 24.68% | 12.18% | 692.6 ms | 0.1x | 5746.8 ms | 8.29 s | 523.2 MB | 4930.0 ms |
| moonshine tiny | transformers | rolling-buffer 8000/1000 ms | 5.19% | 1.13% | 2662.2 ms | 0.3x | 6439.7 ms | 15.00 s | 679.5 MB | 10620.0 ms |
| moonshine base | transformers | offline | 3.90% | 0.57% | 683.5 ms | 0.1x | 6082.0 ms | 8.59 s | 586.9 MB | 5290.0 ms |
| moonshine base | transformers | chunked 2000 ms | 28.57% | 18.41% | 713.5 ms | 0.1x | 5695.7 ms | 8.25 s | 523.2 MB | 5090.0 ms |
| moonshine base | transformers | rolling-buffer 8000/1000 ms | 3.90% | 0.57% | 3226.9 ms | 0.3x | 6674.2 ms | 16.94 s | 681.4 MB | 12390.0 ms |

Moonshine is worth keeping in the candidate set because offline tiny was both
fast and accurate on this clean fixture. The naive chunked mode is much worse,
which is exactly why the benchmark suite needs a GreenLine live replay mode before
we choose a streaming default. Short chunks need VAD-aware boundaries, overlap
handling, context carry, and finalization rules; simply cutting every two
seconds is not representative enough for production quality.

The first rolling-buffer pass is much better than naive fixed chunks but still
behind full-utterance offline transcription on clean LibriSpeech. It emitted 16
stable partials across 26 rolling hypotheses, with 45.99% average prefix-scored
partial WER, 3169.4 ms average first-token latency, 558.4 ms finalization
latency, 266.4 ms average emission lag, and no stale or dropped jobs. That is
the right benchmark shape for GreenLine UX decisions: final accuracy, partial
quality over time, and scheduler pressure are now visible separately.

### Focused Rolling-Buffer Sweep

Local run: clean Hugging Face LibriSpeech `test_wavs`, `rolling-buffer` mode,
`window_ms=8000`, `step_ms=1000`, `commit_lag_ms=1500`,
`min_stable_passes=2`, final pass on VAD endpoint/talk release, no cleanup.
These results validate the replay harness across runtimes; they are still not
GreenLine product defaults until noisy PTT captures are measured.

| Runtime/model | Backend | Final WER | CER | Avg partial WER | First token | Finalize | Emission lag | Stale/drop | Wall time | Peak RSS | CPU time | Notes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Whisper large-v3-turbo Q8_0 | whisper-rs Metal | 3.90% | 0.28% | 51.13% | 11240.9 ms | 13498.5 ms | 8716.5 ms | 0/4 | 66.54 s | 1010.5 MB | 3.42 s | In-process Rust path; dropped windows show Q8 is too slow for 1 s steps here. |
| Whisper large-v3-turbo Q5_0 | whisper-rs Metal | 3.90% | 0.28% | 49.90% | 7372.8 ms | 8404.6 ms | 4425.0 ms | 0/0 | 50.00 s | 725.1 MB | 2.59 s | Best whisper-rs live profile in this focused pass. |
| MLX distil-whisper large-v3 | MLX/Metal | 3.90% | 0.28% | 42.95% | 5844.0 ms | 5840.2 ms | 3750.4 ms | 0/0 | 44.99 s | 831.5 MB | 7.27 s | Faster live timing than whisper-rs, but rolling lost the offline 1.30% WER result. |
| MLX distil-whisper large-v3, warm coalesced | MLX/Metal | 3.90% | 0.28% | 44.80% | 5207.4 ms | 2563.7 ms | 1872.3 ms | 0/5 | 34.11 s | 1692.7 MB | 5.83 s | Rerun with obsolete partials dropped from the shared replay helper; faster than the original queued replay but still slower than tuned whisper-rs on this corpus. |
| MLX whisper large-v3-turbo q4 | MLX/Metal | 3.90% | 0.28% | 43.90% | 6151.4 ms | 8334.0 ms | 4837.0 ms | 0/0 | 51.38 s | 775.9 MB | 5.99 s | Good low-memory MLX profile; same final WER as Q5/Q8. |
| MLX whisper medium 8-bit | MLX/Metal | 2.60% | 0.00% | 52.67% | 15957.1 ms | 12265.1 ms | 10755.7 ms | 0/5 | 63.36 s | 1288.9 MB | 24.73 s | Better final text, but poor live timing and dropped windows. |
| Distil-Whisper large-v3 GGML, queued baseline | whisper-rs Metal | 3.90% | 0.28% | 43.76% | 7669.0 ms | 12923.4 ms | 7531.0 ms | 0/2 | 64.08 s | 1713.4 MB | 2.66 s | Same model family as the MLX distil-large-v3 test; good offline, but the original rolling path over-queued partials. |
| Distil-Whisper large-v3 GGML, tuned live | whisper-rs Metal | 3.90% | 0.28% | 58.07% | 3487.9 ms | 2360.8 ms | 668.6 ms | 0/0 | 20.14 s | 1693.8 MB | 2.76 s | Persistent partial/final states, obsolete partial coalescing, and partial-only caps (`max_tokens=32`, `audio_ctx=256`). This is now the representative whisper-rs live profile for this model. |
| Distil-Whisper large-v3.5 GGML | whisper-rs Metal | 3.90% | 0.28% | 42.94% | 7931.4 ms | 13485.4 ms | 7952.5 ms | 0/2 | 65.59 s | 1718.7 MB | 2.46 s | Better offline WER, but rolling falls back to the same final WER as turbo and uses much more memory than Q5/Q8. |
| Distil-Whisper large-v3.5 | Transformers MPS | 3.90% | 0.28% | 42.88% | 12024.8 ms | 18842.7 ms | 11704.5 ms | 0/3 | 167.29 s | 2439.0 MB | 51.36 s | Actual Distil-Whisper turbo-adjacent checkpoint; too slow in this Transformers/MPS rolling path. |
| WhisperKit distil-large-v3 | Core ML CLI | 3.90% | 0.28% | 48.67% | 13303.8 ms | 27255.1 ms | 15438.5 ms | 3/2 | 106.21 s | 116.3 MB | 24.27 s | CLI-per-window overhead; not representative of an optimized in-process Core ML adapter. |
| Parakeet TDT 0.6B V2 | NeMo MPS | 1.30% | 0.85% | 40.95% | 3745.1 ms | 895.5 ms | 717.7 ms | 0/0 | 36.96 s | 4861.2 MB | 30.02 s | Best live timing and WER here, but memory is too high for many concurrent talkers. |
| Moonshine tiny | Transformers | 5.19% | 1.13% | 45.99% | 3158.0 ms | 550.1 ms | 256.5 ms | 0/0 | 15.00 s | 679.5 MB | 10.62 s | Rolling greatly improves over fixed 2 s chunks, but final WER trails offline tiny. |
| Moonshine base | Transformers | 3.90% | 0.57% | 48.11% | 3194.7 ms | 657.2 ms | 307.9 ms | 0/0 | 16.94 s | 681.4 MB | 12.39 s | Rolling recovers from fixed chunks and matches base offline WER on this corpus. |

Rolling-buffer replay fixed the clearest live-transcription problem: Moonshine
fixed 2 s chunks were 24.68% WER for tiny and 28.57% WER for base, while the
rolling buffer brought those to 5.19% and 3.90%. That confirms fixed chunks are
the wrong live strategy for GreenLine.

The stronger Whisper-family models did not get a final-accuracy benefit from
rolling on clean read speech; they mostly paid repeated-window cost to produce
partials. The useful signal is live behavior. The tuned whisper-rs Distil
large-v3 path now beats the warmed MLX run on average latency, first token,
finalization, and emission lag while keeping the same final WER/CER. The tradeoff
is worse prefix-scored partial WER and higher flicker, which is expected because
the partial pass intentionally uses a shorter audio context and capped token
budget. Q8_0, MLX medium 8-bit, untuned Distil GGML/Metal, Distil-Whisper
large-v3.5 on Transformers/MPS, and WhisperKit CLI still show scheduler
pressure. Parakeet had the best WER/latency balance in the broader sweep but a
4.9 GB process, so it needs a true streaming adapter and multi-talker memory test
before it can be recommended.

#### Whisper-rs Retune

After tuning the Rust rolling replay path, all locally installed whisper-rs
GGML models were rerun with the same clean LibriSpeech corpus. Rolling-live
settings were `window_ms=8000`, `step_ms=1000`, `commit_lag_ms=1500`,
`min_stable_passes=2`, final pass on endpoint, partial `max_tokens=32`,
partial `audio_ctx=256`, and obsolete partial coalescing enabled.

| Model | Rolling WER | Partial WER | First token | Finalize | Emission lag | Avg compute | Stale/drop | Wall | RSS | CPU | Load |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Whisper large-v3-turbo | 3.90% | 52.28% | 3454.1 ms | 1918.4 ms | 752.9 ms | 7036.9 ms | 0/0 | 23.80 s | 1832.1 MB | 5.11 s | 1770.9 ms |
| Whisper large-v3-turbo Q8_0 | 3.90% | 54.38% | 3561.7 ms | 2290.2 ms | 901.4 ms | 8006.0 ms | 0/0 | 24.79 s | 1091.7 MB | 4.06 s | 475.9 ms |
| Whisper large-v3-turbo Q5_0 | 3.90% | 50.04% | 3544.5 ms | 2011.7 ms | 694.9 ms | 6426.2 ms | 0/0 | 20.25 s | 793.7 MB | 3.56 s | 352.4 ms |
| Distil-Whisper large-v3 GGML | 3.90% | 58.07% | 3229.2 ms | 1118.7 ms | 313.6 ms | 2824.5 ms | 0/0 | 10.17 s | 1732.7 MB | 2.20 s | 1265.1 ms |
| Distil-Whisper large-v3.5 GGML | 3.90% | 53.82% | 3370.8 ms | 1911.2 ms | 484.3 ms | 4020.0 ms | 0/0 | 13.70 s | 1709.5 MB | 2.09 s | 876.5 ms |

The same models were also rerun in offline reliable mode to separate final
transcript quality from rolling-partial behavior.

| Model | Offline WER | CER | Avg latency | RTF | Wall | RSS | CPU | Load |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Whisper large-v3-turbo | 3.90% | 0.28% | 2230.8 ms | 0.30x | 8.70 s | 1785.5 MB | 1.59 s | 1811.5 ms |
| Whisper large-v3-turbo Q8_0 | 3.90% | 0.28% | 2130.1 ms | 0.29x | 7.18 s | 1055.6 MB | 0.77 s | 483.6 ms |
| Whisper large-v3-turbo Q5_0 | 3.90% | 0.28% | 2238.4 ms | 0.30x | 7.17 s | 724.0 MB | 0.64 s | 343.9 ms |
| Distil-Whisper large-v3 GGML | 1.30% | 0.28% | 1967.2 ms | 0.27x | 7.15 s | 1674.3 MB | 1.32 s | 1183.5 ms |
| Distil-Whisper large-v3.5 GGML | 1.30% | 0.28% | 2072.5 ms | 0.28x | 7.15 s | 1674.1 MB | 1.06 s | 844.4 ms |

Current recommendation from the available whisper-rs models: use
Distil-Whisper large-v3 GGML as the accuracy-first live/default candidate when
memory allows. It has the best rolling latency and the best offline WER in this
local sweep. Keep Whisper large-v3-turbo Q5_0 as the low-memory option: it is
less accurate on this corpus, but it uses under half the memory of the Distil
models and has the fastest load time.

### Acceptance Notes

Benchmark segment settings independently: `fast`, `balanced`, `reliable`, chunk
length, overlap, VAD threshold, prompt/context behavior, and finalization delay.
Benchmark cleanup variants independently: raw processed ingest, built-in cleanup,
WebRTC/RNNoise/DeepFilterNet where available, and normalization on/off.

The model catalog should not change defaults based on guesses. Add or recommend
models in the System model manager only after benchmark reports show a clear
quality, latency, or resource advantage for GreenLine use cases.
