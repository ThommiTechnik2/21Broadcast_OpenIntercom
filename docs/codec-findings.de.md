# Erkenntnisse zu Codecs

**Deutsch** | [English](codec-findings.md)

Dieses Dokument hält die praktischen Erkenntnisse zu Codecs und Audiohardware
aus der bisherigen Prototyp-Arbeit fest. Es umfasst die Codecs am GreenLine-Rand,
die Mischer-Domäne des Servers, Opus-Profile und den Weg über das
Ai-Thinker ESP32 Audio Kit V2.2 / ES8388.

## Aktuelle Architektur

- Die Mischer-Domäne des Servers ist immer 48 kHz Mono-PCM.
- Clients dürfen Audio mit niedrigerer Rate senden. Der Server dekodiert bzw.
  resampelt aber jede eingehende Quelle in die 48-kHz-Mischer-Domäne, bevor
  Routing, IFB-Ducking, Verstärkung pro Sprecher, Stereo-Panning, Limiter,
  Aufnahme und Transkriptions-Abgriffe greifen.
- Der Server sendet pro Hörer genau einen gemischten Ausgangsstrom.
  Stereo-Empfang ist ein Ausgabeformat auf Hörerseite; Quellen werden weiterhin
  mono angenommen.
- UDP-Audiopakete nutzen Protokoll v2 mit expliziten Zielen: Kanal,
  Direkt-Benutzer oder gemischte Server-Ausgabe.

## PCM-Codecs

| Codec | Rate | Frame | Nutzlast | Gedacht für |
| --- | ---: | ---: | ---: | --- |
| `pcm16` | 16 kHz mono | 10 ms / 160 Samples | 320 Byte | geringste PCM-Bandbreite, Debug-Fallback, stromsparende Geräte |
| `pcm24` | 24 kHz mono | 10 ms / 240 Samples | 480 Byte | mittlere PCM-Qualitätsstufe für ESP32/Pi, wenn kein Opus gewünscht ist |
| `pcm48` | 48 kHz mono oder Stereo-Empfang | 10 ms / 480 Mono-Samples | 960 Byte mono, 1920 Byte stereo | Qualitätsreferenz, LAN-/kabelgebundene Produktionswege |

Wichtige Namensentscheidung: `pcm24` und `pcm48` bezeichnen die Abtastrate,
nicht die Bittiefe. Alle aktuellen PCM-Pakete enthalten vorzeichenbehaftete
16-Bit-Samples in Little-Endian. `pcm24` bedeutet 24 kHz PCM16; `pcm48`
bedeutet 48 kHz PCM16.

Erkenntnisse aus dem Betrieb:
- `pcm48` ist die saubere Qualitätsreferenz. Verwenden, wenn die Bandbreite da
  ist.
- `pcm16` funktioniert, klingt aber spürbar schlechter, weil Bandbreite und
  Abtastrate am Rand niedriger sind. Auf dem ESP32 nutzt es inzwischen lineare
  Interpolation beim 16-kHz-Empfang und einen kleinen FIR-Filter vor der
  Dezimierung von 48 kHz auf 16 kHz. Das mindert die Rauheit, ohne das
  Bandbreitenziel des Codecs zu ändern.
- `pcm24` ist die sinnvolle Mittelstufe für Geräte, die sich `pcm48` nicht
  leisten können, aber besser klingen sollen als mit `pcm16`.
- Verarbeitung auf dem Server kann Sprache mit niedriger Rate verbessern, aber
  keine analoge Übersteuerung und keinen schlechten Aufnahmeweg reparieren.

## Verarbeitungs-Engines des Servers

Die Verarbeitung wird pro Client im Objekt `processing` konfiguriert:

- `engine = "built_in"`: die aktuelle Kette mit geringer Latenz aus Hochpass,
  Noise-Gate/VAD, Transienten-Unterdrückung, Kompressor/AGC und
  Präsenz-Anhebung. Das ist der Standard und braucht keine externe Runtime.
- `engine = "rnnoise"`: Xiph RNNoise im selben Prozess. Es arbeitet direkt auf
  den 48-kHz-/10-ms-Frames der Mischer-Domäne und ist der erste Weg zur
  KI-gestützten Rauschunterdrückung. Gut geeignet für verrauschte Laptop- und
  Raummikrofone, wenn der Erhalt der Hintergrundatmosphäre weniger wichtig ist.
- `engine = "webrtc"`: Integration des mitgelieferten WebRTC Audio Processing
  Module. Läuft im Prozess des Server-Binarys und bietet Hochpass,
  Rauschunterdrückung, AGC/Limiter und Sprachaktivitätserkennung auf
  48-kHz-/10-ms-Frames.
- `engine = "deepfilternet"`: hochwertige Verarbeitung im Stil von
  DeepFilterNet. Wird pro Client ausdrücklich aktiviert, hat einen Pfad
  `deep_filter_model` und führt kompatible ONNX-Modellpakete (`.tar.gz`/`.tgz`)
  über Tract aus, oder vollständige Core-ML-Paketordner auf macOS-Builds mit
  `processing-deepfilternet-coreml`. Jeder Client nutzt einen eigenen
  Worker-Thread pro Benutzer, sodass langsame Inferenz auf einen Fallback
  ausweicht, statt die Audio-Annahme zu blockieren. `deep_filter_backend`
  kann `auto`, `tract` oder `coreml` anfordern, und `apple_compute_units`
  speichert das bevorzugte Apple-Core-ML-Ziel. Die Admin-Oberfläche durchsucht
  standardmäßig `deepfilternet-models/`. PyTorch-Checkpoint-Pakete (`.zip`)
  sind keine Laufzeitmodelle für das Server-Backend.

Das Array `pipeline` kann Verarbeitungsstufen nacheinander ausführen. Eine leere
Pipeline führt die gewählte `engine` als einzige Stufe aus. Sinnvolle Presets
sind `webrtc -> built_in` für betriebssystemunabhängige Bereinigung von
Laptop-Mikrofonen, `webrtc -> rnnoise -> built_in` für kräftigere Bereinigung
und `rnnoise -> built_in`, wenn KI-Unterdrückung ohne die AGC von WebRTC laufen
soll.

Der Verarbeitungsstatus meldet die angeforderte Engine, die Verfügbarkeit pro
Stufe, Details zum Fallback, Ein-/Ausgangs-RMS, Gate-Zustand,
Gain-Reduction und die Verstärkung der Lautheitsnormalisierung. Das ist im
Admin-Zustand bewusst sichtbar, damit Bediener unterscheiden können zwischen
„WebRTC/RNNoise/DeepFilterNet ist aktiv“, „DeepFilterNet ist konfiguriert, fällt
aber gerade zurück“ und „der Leveler hebt bzw. senkt einen bestimmten Client“.

Der Block `processing.normalization` ist ein Lautheits-Leveler für Sprache,
keine Rauschunterdrückung. Er läuft nach der Bereinigung und vor den
Routing-/Mischer-Verstärkungen. Er sorgt dafür, dass Flüstern, normale Sprache
und laute Sprache mit ähnlicher wahrgenommener Lautheit ankommen.
`noise_floor_rms` hoch genug halten, damit die Raumatmo in Sprechpausen nicht
angehoben wird. Gute Startwerte:

- Laptop-Mikrofon: Ziel-RMS `0.14`, max. Anhebung `4`, max. Absenkung `8`,
  Anpassung `250 ms`, Rauschboden `0.012`.
- ESP32-/Ai-Thinker-Board-Mikrofon: Ziel-RMS `0.13`, max. Anhebung `3`,
  max. Absenkung `8`, Anpassung `300 ms`, Rauschboden `0.015`.
- Headset-Mikrofon: Ziel-RMS `0.14`, max. Anhebung `3`, max. Absenkung `6`,
  Anpassung `220 ms`, Rauschboden `0.010`.
- Eingang einer Produktions-Bridge: Ziel-RMS `0.16`, max. Anhebung `1.5`,
  max. Absenkung `4`, Anpassung `500 ms`, Rauschboden `0.006`.

Unter macOS den Server mit `--features macos-accelerated` bauen. Das aktiviert
die mitgelieferten Bereinigungs-Engines sowie whisper.cpp mit
Metal-Unterstützung über `whisper-rs` für die eingebaute Aufnahme und
Live-Transkription. Die Tauri-App „GreenLine Server“ nutzt diesen
Funktionsumfang, wenn sie mit `--features native` gebaut wird. DeepFilterNet
bietet im Konfigurations-/Statusmodell Einstellungen für das Apple-Backend und
die Suche nach lokalen Core-ML-Paketen. Vollständige Core-ML-Paketordner laufen
auf macOS-Builds mit `processing-deepfilternet-coreml` über Core ML;
ONNX-Archive laufen weiter über die Tract-Runtime, mit ausdrücklichem
Fallback-Hinweis, wenn Core ML angefordert wurde.

## Opus-Profile

Opus wird mit `codec = "opus"` plus einem separaten Profil gewählt. Stereo ist
eine eigene Hörer-Einstellung und wird für Opus-Profile unterstützt;
Stereo-Bitraten sind doppelt so hoch wie die Mono-Bitrate.

| Profil | Rate | Mono-Bitrate | Komplexität | Bandbreite | Gedacht für |
| --- | ---: | ---: | ---: | --- | --- |
| `speech-16-low` / `speech_16_low` | 16 kHz | 20 kbit/s | 3 | Wideband | Sprache mit geringer Bandbreite |
| `speech-24-standard` / `speech_24_standard` | 24 kHz | 32 kbit/s | 5 | Superwideband | Standard-Sprache in GreenLine |
| `speech-48-high` / `speech_48_high` | 48 kHz | 56 kbit/s | 8 | Fullband | hochwertige Sprache |
| `music-48` / `music_48` | 48 kHz | 80 kbit/s | 8 | Fullband | Programm- bzw. musikähnliche Zuspielungen |

Encoder-Einstellungen im gemeinsamen Opus-Weg von Client und Server:
- VBR aktiviert.
- Constrained VBR aktiviert.
- In-Band-FEC aktiviert.
- Erwarteter Paketverlust: 5 %.
- Der Opus-Signalmodus folgt dem Profil: Sprachprofile nutzen
  sprachorientierte, das Musikprofil musikorientierte Einstellungen.

Erkenntnisse aus dem Betrieb:
- Opus sollte nicht hinter einem Cargo-Feature versteckt sein; Server und
  normale Rust-Clients sollten es standardmäßig unterstützen.
- Der ESP32 sollte Opus erst ankündigen, wenn die Firmware das gewählte Profil
  zuverlässig kodieren und dekodieren kann.
- Opus-Qualitätsprobleme, die nach Stille oder starker Verzerrung klingen, sind
  meist ein Missverhältnis bei Profil, Rate oder Kanallayout, kein
  Routingproblem.

## Stereo-Empfang

- Stereo ist eine Hörer-Einstellung, keine Eigenschaft des Codecs.
- Mono-Quellframes werden auf dem Server in einen Stereo-Mix pro Hörer
  gepannt.
- `pcm48`-Stereo gibt verschränkte (interleaved) 16-Bit-Samples links/rechts
  aus.
- Opus-Stereo wird durch Kodieren/Dekodieren von zweikanaligem Opus mit der
  Rate des gewählten Profils aktiviert.
- PCM mit niedrigerer Rate bleibt vorerst mono. Wird Stereo gebraucht, `pcm48`
  oder Opus verwenden.

## Erkenntnisse zur Aufnahme unter macOS

- Das rohe MacBook-Mikrofon kann schlechter klingen als in normalen
  Sprach-Apps, weil diese oft die Sprachverarbeitung der Plattform und/oder
  Sprachisolation nutzen.
- Der Standardmodus von `VoiceProcessingIO` kann Transienten von Tastatur und
  Gehäuse trotzdem durchlassen. Die macOS-Sprachisolation unterdrückt sie
  besser, die App kann Sprachisolation aber nicht erzwingen; der Benutzer
  steuert sie über die Mikrofonmodus-Auswahl von macOS.
- Die lokale Desktop-Oberfläche liest inzwischen den aktiven bzw. bevorzugten
  Mikrofonmodus aus AVFoundation und kann aus dem Stats-Dialog Apples
  Mikrofonmodus-Auswahl öffnen.
- Ein desktopseitiger Transienten-Unterdrücker und ein Stille-Gate gegen
  leise Klicks werden jetzt vor dem Senden angewendet. Sie mindern
  Tastaturgeräusche und zerhackte Reste der Sprachisolation.
- Hören die Klicks im ESP32-Kopfhörer auf, sobald der Mac-Client stumm ist,
  kommt die Ursache aus dem Sendestrom des Macs und nicht vom
  Kopfhörerverstärker des ESP32 selbst.

## Erkenntnisse zu ESP32 / ES8388

Zielboard: Ai-Thinker ESP32 Audio Kit V2.2 / ESP32-A1S mit ES8388.

Aktuelle Codec-Unterstützung der Firmware:
- Kündigt `pcm16`, `pcm24` und `pcm48` an.
- Opus ist zurückgestellt.
- ES8388/I2S bleibt fest auf `48 kHz`, `16 Bit`, Stereo. PCM16 und PCM24
  werden am Paketrand per Software umgerechnet; PCM48 bleibt nativ.

Erkenntnisse zum Aufnahmeweg:
- Der Weg über das Board-Mikrofon muss mit Capture-Health diagnostiziert
  werden, bevor die Software-Verstärkung erhöht wird.
- Starten mit: differenzielles Board-Mikrofon, PGA 9 dB, Aufnahme links,
  Software-Verstärkung 100 %, Aufnahme-Hochpass an, ES8388-ALC an,
  ES8388-Noise-Gate an.
- `capture_channel = average` bei der Inbetriebnahme des differenziellen
  Mikrofons vermeiden; die Mittelung kann das gewünschte Sprachsignal teilweise
  auslöschen.
- Zuerst die analoge Pegelstruktur richtig einstellen. Die Server-DSP ist eine
  Bereinigungsstufe, keine Reparatur für ES8388-Übersteuerung oder einen
  falschen analogen Eingangsweg.

Erkenntnisse zum Wiedergabeweg:
- Die Wiedergabequalität des ESP32 steigt deutlich mit höheren
  Netzwerk-Codec-Raten, weil der Hardware-Weg ohnehin fest auf 48 kHz steht.
  `pcm48` vermeidet Resampling der Pakete, während `pcm16` und `pcm24`
  Bandbreite gegen Qualität tauschen.
- Hardwaretests haben bestätigt, dass `pcm48` auf dem Ai-Thinker ESP32 Audio
  Kit V2.2 ausgezeichnet klingt. `pcm16` ist mit einem leichten
  Interpolations-/FIR-Resampler besser geworden, `pcm48` bleibt aber die
  Qualitätsbasis für dieses Board.
- Die Firmware meldet jetzt Tiefe, Unterläufe und Überläufe der
  Wiedergabe-Warteschlange.
- `speaker_software_gain_percent` ist ein globaler Wiedergabe-Skalierer in der
  Firmware. Der ES8388-Ausgangstreiber wird nur als an/stumm behandelt;
  normale Pegeländerungen passieren im ständig laufenden
  Software-Wiedergabestrom.
- Die ESP32-Firmware hat lokale Diagnosemodi für die Hardware-Inbetriebnahme:
  `output-test`, `capture-test` und `local-loopback`. Diese vor dem
  Server-Routing verwenden, wenn die Wiedergabe still ist oder nur knistert.
- Eine kleine Vorfüllung der Wiedergabe plus Ein-/Ausblenden beseitigt harte
  Übergänge von Null zu Audio, die als Klicks im Kopfhörer zu hören waren.
- Der aktive Firmware-Weg nutzt die alte ESP-IDF-I2S-API plus eine manuelle
  ES8388-Registersequenz, weil das der bekannt funktionierende Weg für dieses
  Board ist. `output-test` schaltet die brauchbaren ES8388-Ausgangsprofile und
  die Polarität des PA-GPIOs durch. Ist jeder Durchlauf still oder knisternd,
  liegt der Fehler im ES8388-/I2S-Framing, im Takt, in der PA-Freigabe oder im
  analogen Routing des Boards, nicht im UDP-Empfang oder im Server-Mischer.
- Der normale Start spielt keinen eigenen direkten I2S-Testton beim Booten.
  Er nutzt denselben weichen Verbindungston wie im Zustand
  „Wiederverbinden/getrennt“, nachdem der Wiedergabe-Task gestartet ist.
- ES8388-Register-Dumps gehören jetzt zur Inbetriebnahme. Sie werden nach der
  Codec-Initialisierung und nach Änderungen der vom Server verwalteten
  Audiokonfiguration ausgegeben, mit Warnungen, wenn der Chip vom
  beabsichtigten Zustand bei Steuerung, Power, Format, Mischer oder
  Ausgangsroute abweicht.
- Die ES8388-Inbetriebnahme sollte standardmäßig 16-Bit-I2S-Slots nutzen, weil
  Codec-Register und Firmware-Puffer auf 16-Bit-Samplewörter ausgelegt sind.
  Die Option mit 32-Bit-Slots ist nur zur Diagnose des Leitungs-Framings
  nützlich.
- Die Mikrofonaufnahme des ESP32 darf auf dem Audio-Kern keine UDP-Sendungen
  ausführen. Eine begrenzte TX-Paketwarteschlange lässt die Aufnahme bei
  WLAN-Hängern Pakete verwerfen, statt die I2S-Wiedergabe auszuhungern, was
  als Klicken im Headset zu hören wäre.

## Erkenntnisse zu ES8388-Sidetone / Bypass

Es gibt zwei Sidetone-Wege:

- Firmware-Sidetone: Der ESP32 liest Mikrofon-Samples, mischt sie in die
  I2S-Wiedergabe und schreibt den kombinierten Frame. Das ist sicherer und
  berechenbar, aber nicht verzögerungsfrei.
- ES8388-Codec-Bypass: Der ES8388 leitet den analogen Eingang intern in den
  Ausgangsmischer. Das ist nahezu verzögerungsfrei, hängt aber stark vom
  Hardware-Routing ab und kann sofort rückkoppeln.

Aktueller Firmware-Stand: Codec-Bypass-Sidetone wird für ältere Admin-JSON
noch eingelesen, im Normalbetrieb aber fest abgeschaltet, solange sich GOU-59
auf einen wiederholbaren Wiedergabe-/Aufnahme-Grundstand konzentriert. Die
folgenden Erkenntnisse bleiben für das spätere Thema „Mithören nahezu ohne
Verzögerung“ erhalten.

Wichtige Erkenntnis zu den ES8388-Registern:
- Register 38 (`DACCONTROL16`) wählt, welche analoge Quelle den
  Ausgangsmischer speist (`LMIXSEL` / `RMIXSEL`).
- Register 39 und 42 (`DACCONTROL17` / `DACCONTROL20`) schalten DAC-zu-Mischer
  und Eingang-zu-Mischer ein und setzen die Mischerverstärkung
  (`LI2LOVOL` / `RI2ROVOL`) von −15 dB bis +6 dB.
- Im Codec-Bypass-Modus muss der Mischerwert für DAC plus Eingang im
  Line-Bypass-Bereich des ES8388 liegen (`0x40` bis `0x78`, `0x50` entspricht
  0 dB). Der Wert nur für den DAC ist `0x90`. Ein falscher Wert im Stil von
  `0xC0` kann den Codec wach lassen, aber verhindern, dass die
  Server-/I2S-Wiedergabe den Kopfhörermischer erreicht.
- Register 46–49 (`DACCONTROL24` bis `DACCONTROL27`) setzen die Lautstärke des
  ES8388-Ausgangstreibers. Normalerweise stehen sie auf 0 dB, aber eine
  Mikrofon-Bypass-Verstärkung über 200 % hebt den Ausgangstreiber bis an die
  Grenze des Codecs an. Das macht auch die Server-Wiedergabe lauter; es ist
  also eher eine letzte Lautheitsanhebung als eine reine
  Mikrofonverstärkung.
- Unser ursprünglicher Line-Bypass-Weg wählte immer LIN2/RIN2. Eine Änderung
  der Line-Bypass-Verstärkung wirkte deshalb nicht richtig auf mic1/mic2, weil
  die Mischerquelle weiterhin der rohe Line-Eingang war.
- Für die ADC-Eingänge mic1, mic2 und differenziell wählt die Firmware jetzt
  den ES8388-ADC-Eingang P/N hinter dem Mikrofonverstärker als Bypass-Quelle
  und wendet die separate `mic_bypass_gain_percent` an.
- Für die ADC-Eingänge line1/line2 bleibt die Firmware beim rohen Line-Bypass
  und `codec_bypass_gain_percent`.

Aktuelle Regler für die Bypass-Verstärkung:

| Einstellung | Gilt für | Hinweise |
| --- | --- | --- |
| `firmware_gain_percent` | nur Firmware-Sidetone | vom ESP32 in die Wiedergabe gemischt |
| `codec_bypass_gain_percent` | Bypass line1/line2 | roher LIN/RIN-Mischerweg des ES8388 |
| `mic_bypass_gain_percent` | Bypass mic1/mic2/differenziell | 0–200 % nutzt die Mischerverstärkung des ES8388; über 200 % wird zusätzlich der Ausgangstreiber angehoben |

Aktuelle Zuordnung der ES8388-Bypass-Quellen:

| ADC-Eingang | Bypass-Quelle |
| --- | --- |
| `line1` | LIN1/RIN1 |
| `line2` | LIN2/RIN2 |
| `mic1` | ADC P hinter dem Mikrofonverstärker |
| `mic2` | ADC N hinter dem Mikrofonverstärker |
| `difference` + Aufnahme rechts | ADC N hinter dem Mikrofonverstärker |
| `difference` + Aufnahme links oder gemittelt | ADC P hinter dem Mikrofonverstärker |

Die Firmware meldet `active_bypass_source` in
`capture_health.codec_config`. Dieses Feld in der Admin-Oberfläche nutzen, um
das Sidetone-Verhalten zu prüfen.

## Quellen

- Die Doku zum ES8388-Treiber in Espressif ADF beschreibt die
  ADC-Eingangsmodi und die Mikrofon-PGA-Steuerung des ES8388:
  https://docs.espressif.com/projects/esp-adf/en/latest/api-reference/abstraction/es8388.html
- Der ES8388-Quellcode in Espressif ADF zeigt die übliche
  Line-Bypass-Einrichtung mit `DACCONTROL16`, `DACCONTROL17`, `DACCONTROL20`
  und `DACCONTROL21`:
  https://raw.githubusercontent.com/espressif/esp-adf/master/components/audio_hal/driver/es8388/es8388.c
- Datenblatt/Benutzerhandbuch des ES8388 dokumentieren die Quellwahl in
  `DACCONTROL16`, die Mischer-Freigabe-/Verstärkungsbits in `DACCONTROL17` /
  `DACCONTROL20` und den Verstärkungsbereich des Ausgangsmischers:
  https://pcbartists.com/wp-content/uploads/2022/12/es8388-datasheet-english.pdf
