# PGM-Vorschau für Remote-Kommentatoren (Schritt 1)

Testaufbau: OBS → MediaMTX → Browser per WebRTC (WHIP rein, WHEP raus).
Ziel ist, die echte Bildverzögerung zu messen, bevor die Kommentatorenseite
gebaut wird.

Später läuft hier **nur das Bild**. Den PGM-Ton bekommen die Kommentatoren als
Listen-Kanal über die Intercom (Bridge), genau wie bei Riedel.

## Einrichten

```sh
cd tools/pgm-preview
./fetch-mediamtx.sh            # lädt MediaMTX nach bin/ (mit Prüfsumme)
./bin/mediamtx mediamtx.yml    # startet den Medienserver
```

Ports: 8889/TCP (WHIP/WHEP), 8189/UDP (WebRTC-Medien), 8890/UDP (SRT).

## OBS (33, Deutsch)

Einstellungen → Stream:

- Dienst: **WHIP**
- Server: `http://<Rechner-IP>:8889/pgm/whip`
- Bearer-Token: leer

Einstellungen → Ausgabe: Keyframe-Intervall **1 s**. Dann startet das Bild
im Browser schneller. Dann **Streaming starten**.

Alternative SRT: `srt://<Rechner-IP>:8890?streamid=publish:pgm`.
Das Bild läuft auch so. AAC-Ton kann der Browser per WebRTC aber nicht
abspielen.

## Ansehen

```sh
python3 -m http.server 8090
```

Dann im Browser `http://<Rechner-IP>:8090/player.html` öffnen und auf
**Verbinden** klicken. Mit `?autoplay` am Ende verbindet die Seite sofort,
mit `?whep=<URL>` lässt sich ein anderer Server angeben.

Unten zeigt die Seite Auflösung, Bitrate, Jitterpuffer und RTT. Verzögerung
messen: in OBS eine Uhr mit Millisekunden einblenden und den Bildschirm mit
OBS-Vorschau und Browser zusammen abfotografieren.
