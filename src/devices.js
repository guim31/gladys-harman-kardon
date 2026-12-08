// -----------------------------------------------------------------------------
// Receivers -> Gladys devices (pure). One device per receiver of the
// configuration. The protocol gives no serial number nor MAC address: the id
// is the address typed by the user (plus the port when it is not 10025), so
// the receiver needs a fixed IP address.
//
// Categories of the core: `television/binary` for the power (a switch),
// `television/volume-up`, `volume-down` and `volume-mute` are push buttons in
// the front (no state: the protocol has only relative volume and a mute
// toggle), `text/select` for the source. Nothing is read back from the
// receiver: power and source are the last command sent (`has_feedback: false`).
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as C,
  DEVICE_FEATURE_TYPES as T,
} from '@gladysassistant/integration-sdk';
import { NAMES } from './i18n.js';
import { DEFAULT_PORT } from './hk/protocol.js';

export const DEVICE_TYPE = 'avr';

/** Feature keys: frozen once published, in their display order. */
export const FEATURES = Object.freeze({
  POWER: 'power',
  VOLUME_DOWN: 'volume_down',
  VOLUME_UP: 'volume_up',
  MUTE: 'mute',
  SOURCE: 'source',
});

/** The id of a receiver: `192.0.2.10`, `avr.local`, `192.0.2.10-10026`, `fe80--1`. */
export function platformIdOf({ host, port }) {
  const base = host.toLowerCase().replace(/[^a-z0-9.-]/g, '-');
  return port === DEFAULT_PORT ? base : `${base}-${port}`;
}

export const idsOf = (gladys, receiver) => gladys.externalIds(DEVICE_TYPE, platformIdOf(receiver));

const push = (type) => ({
  category: C.TELEVISION,
  type,
  min: 0,
  max: 1,
  read_only: false,
  has_feedback: false,
  keep_history: false,
});

function featureSpec(key, sources) {
  switch (key) {
    case FEATURES.POWER:
      return {
        category: C.TELEVISION,
        type: T.TELEVISION.BINARY,
        min: 0,
        max: 1,
        read_only: false,
        has_feedback: false,
        keep_history: true,
      };
    case FEATURES.VOLUME_DOWN:
      return push(T.TELEVISION.VOLUME_DOWN);
    case FEATURES.VOLUME_UP:
      return push(T.TELEVISION.VOLUME_UP);
    case FEATURES.MUTE:
      return push(T.TELEVISION.VOLUME_MUTE);
    default:
      return {
        category: C.TEXT,
        type: T.TEXT.SELECT,
        min: 0,
        max: 0,
        read_only: false,
        has_feedback: false,
        keep_history: false,
        supported_options: sources.map((name) => ({ value: name, label: name })),
      };
  }
}

export function deviceName({ host, port }) {
  return port === DEFAULT_PORT ? `Harman Kardon ${host}` : `Harman Kardon ${host}:${port}`;
}

export function buildDevice(gladys, receiver, config) {
  const ids = idsOf(gladys, receiver);
  const names = NAMES[config.language] ?? NAMES.en;
  return {
    name: deviceName(receiver),
    external_id: ids.device,
    should_poll: false,
    params: [
      { name: 'IP_ADDRESS', value: receiver.host },
      { name: 'PORT', value: String(receiver.port) },
    ],
    features: Object.values(FEATURES).map((key) => ({
      name: names[key],
      external_id: ids.feature(key),
      ...featureSpec(key, config.sources),
    })),
  };
}

export const buildDevices = (gladys, config) =>
  config.receivers.map((receiver) => buildDevice(gladys, receiver, config));

/** The receiver of a device external id, or undefined. */
export const receiverOf = (gladys, config, deviceExternalId) =>
  config.receivers.find((receiver) => idsOf(gladys, receiver).device === deviceExternalId);

/** `{ receiver, key }` of a feature external id, or undefined. */
export function featureOf(gladys, config, featureExternalId) {
  for (const receiver of config.receivers) {
    const prefix = `${idsOf(gladys, receiver).device}:`;
    if (String(featureExternalId ?? '').startsWith(prefix)) {
      return { receiver, key: String(featureExternalId).slice(prefix.length) };
    }
  }
  return undefined;
}

/** The source of the list matching a typed name (case and spaces ignored). */
export function matchSource(sources, wanted) {
  const clean = (text) =>
    String(text ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();
  return sources.find((name) => clean(name) === clean(wanted));
}
