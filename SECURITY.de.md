# Sicherheitsrichtlinie

**Deutsch** | [English](SECURITY.md)

## Meldungen

Bitte melde Sicherheitsprobleme vertraulich an die Maintainer des Projekts.
Eröffne keine öffentlichen Issues für Schwachstellen, geleakte Zugangsdaten
oder Material zur Geräte-Provisionierung.

## Unterstützter Umfang

Dieses Projekt ist ein Intercom-System in früher Entwicklung, gedacht für
vertrauenswürdige lokale Netzwerke. Die Steuer- und Admin-Schnittstellen des
Servers lassen sich mit Bearer- oder Basic-Auth-Tokens schützen. Das Projekt
bietet derzeit aber kein WAN-taugliches TLS, keine Identity Federation, kein
NAT-Traversal und keine Push-Notification-Infrastruktur.

## Regeln für das öffentliche Repository

- Niemals WLAN-Zugangsdaten, Apple-Signing-Dateien, Provisioning-Profile,
  private Schlüssel, lokale State-JSON-Dateien, Debug-Audio oder erzeugte
  Build-Ausgaben committen.
- Jeden Zugang, der im Repository oder in Terminal-Logs aufgetaucht ist,
  austauschen (rotieren).
- Vor dem Veröffentlichen eines Branches `tools/check-public-secrets.sh` und
  `tools/check-generated-artifacts.sh` ausführen.
