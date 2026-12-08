# Harman Kardon AVR for Gladys Assistant

A [Gladys Assistant](https://gladysassistant.com) external integration for **Harman Kardon
network AV receivers** (AVR 151S, 161S, 171S, 370, 1510, 1610, 3700… and some BDS systems), over
the local network with the commands of the **HK Remote** app (TCP port 10025). No account, no
cloud.

> **Developed without the hardware: feedback welcome.** The protocol is the one the community
> captured from the HK Remote app (see the credits); the integration was tested against a
> simulated receiver written from it (`test/fixtures/fakeAvr.js`), never against a real unit.

## What it does

- One Gladys device per receiver: **power**, **volume down / up** and **mute** buttons, and a
  **source** list (names from the configuration).
- A **network check** of each receiver (every minute by default): a receiver that leaves the
  network is shown off, and a scene trigger fires when it leaves or comes back.
- Two scene actions: **press any remote key** (power, volume, mute, sleep, transport, menu
  navigation…) up to 20 times, and **select a source** by name, optionally after power on.
- A dashboard widget: network status, last commands, power, volume and mute buttons.
- English, French, German and Spanish.

## Requirements

- Gladys Assistant 5.1.0 or later.
- The receiver on the same network as Gladys, reachable on TCP port 10025 (the port of the
  HK Remote app), with a fixed IP address.

## Installation

In Gladys: **Integrations → Install from GitHub**, then enter
`https://github.com/guim31/gladys-harman-kardon`. Open the integration, enter the IP addresses
of your receivers (and the source names they show), then add them from the **Discovery** tab.
The user documentation is in [`docs/`](docs/en.md) (also in French, German and Spanish).

## Limits

- **The protocol is write-only**: the receiver acknowledges nothing and cannot be asked for its
  state. Power and source show the last command sent from Gladys; the volume has no value (up
  and down steps only); the mute is a toggle. A change made with the remote is not seen.
- Main zone only.
- Many receivers close their network server in standby (or a few minutes after power off,
  depending on the firmware): Gladys cannot turn them on then.
- Source names must match what the receiver shows on screen.

## Development

```bash
npm ci
npm run format:check && npm run lint && npm test
node test/fixtures/fakeAvr.js 10025 [host]   # a fake receiver that prints what it receives
```

See [`CLAUDE.md`](CLAUDE.md) for the architecture and the protocol notes.

## Credits

- [`hkavr`](https://github.com/Devqon/hkavr) by Sander Geerts (MIT), the library of the
  [Home Assistant Harman Kardon AVR integration](https://www.home-assistant.io/integrations/harman_kardon_avr)
  (Apache 2.0): request format, command names, default source list.
- [`HKAPI`](https://github.com/KarimGeiger/HKAPI) by Karim Geiger (MIT): the full key list of
  the HK Remote app, the tested models, and the behaviour reports (network server closed in
  standby, `heart-alive` answer).
- Cover: the Harman Kardon logo from
  [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Harman_Kardon_logo.svg) (public
  domain, trademark of its owner).
- No code was copied: the integration is a new JavaScript implementation of the protocol.

This project is not affiliated with, endorsed by or sponsored by Harman International or
Samsung. Harman Kardon and the product names are trademarks of their owners.

## License

[Apache 2.0](LICENSE)
