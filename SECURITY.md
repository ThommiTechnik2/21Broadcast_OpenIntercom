# Sicherheitsrichtlinie / Security Policy

[Deutsch](#deutsch) | [English](#english)

## Deutsch

### Meldungen

Bitte melde Sicherheitsprobleme vertraulich an die Maintainer des Projekts.
Eröffne keine öffentlichen Issues für Schwachstellen, geleakte Zugangsdaten
oder Material zur Geräte-Provisionierung.

### Unterstützter Umfang

Dieses Projekt ist ein Intercom-System in früher Entwicklung, gedacht für
vertrauenswürdige lokale Netzwerke. Die Steuer- und Admin-Schnittstellen des
Servers lassen sich mit Bearer- oder Basic-Auth-Tokens schützen. Das Projekt
bietet derzeit aber kein WAN-taugliches TLS, keine Identity Federation, kein
NAT-Traversal und keine Push-Notification-Infrastruktur.

### Regeln für das öffentliche Repository

- Niemals WLAN-Zugangsdaten, Apple-Signing-Dateien, Provisioning-Profile,
  private Schlüssel, lokale State-JSON-Dateien, Debug-Audio oder erzeugte
  Build-Ausgaben committen.
- Jeden Zugang, der im Repository oder in Terminal-Logs aufgetaucht ist,
  austauschen (rotieren).
- Vor dem Veröffentlichen eines Branches `tools/check-public-secrets.sh` und
  `tools/check-generated-artifacts.sh` ausführen.

## English

### Reporting

Please report security issues privately to the project maintainers. Do not open
public issues for vulnerabilities, leaked credentials, or device provisioning
material.

### Supported Scope

This project is an early development intercom system intended for trusted local
networks. The server control and admin surfaces can be protected with bearer or
basic-auth tokens, but the project does not currently provide WAN-safe TLS,
identity federation, NAT traversal, or push-notification infrastructure.

### Public Repository Rules

- Never commit Wi-Fi credentials, Apple signing files, provisioning profiles,
  private keys, local state JSON, debug audio, or generated build output.
- Rotate any credential that has appeared in the repository or terminal logs.
- Run `tools/check-public-secrets.sh` and `tools/check-generated-artifacts.sh`
  before publishing a branch.
