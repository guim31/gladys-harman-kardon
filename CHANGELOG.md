# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-08

### Added

- Harman Kardon network AV receivers on the local network (HK Remote protocol,
  TCP port 10025), several receivers per integration.
- One device per receiver: power, volume down and up, mute toggle, and a source
  list taken from the configuration. Power and source show the last command
  sent (the receiver reads nothing back).
- A network check of each receiver: shown off when it leaves the network, and a
  scene trigger when it leaves or comes back.
- Scene actions: press any key of the HK Remote app up to 20 times, select a
  source by name (optionally after power on).
- A dashboard widget: network status, last commands, power, volume and mute
  buttons.
- English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-harman-kardon/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-harman-kardon/releases/tag/v1.0.0
