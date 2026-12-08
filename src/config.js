// -----------------------------------------------------------------------------
// Configuration: defaults (mirrors of the manifest `config_schema`) and
// normalization, so the rest of the code never deals with a missing or
// mistyped value.
// -----------------------------------------------------------------------------

import { isIP } from 'node:net';
import { DEFAULT_PORT, DEFAULT_SOURCES } from './hk/protocol.js';

export const LANGUAGES = Object.freeze(['en', 'fr', 'de', 'es']);

/** Seconds between two reachability checks (a select: the form has no step). */
export const REFRESH_INTERVALS = Object.freeze(['30', '60', '300']);

export const MAX_RECEIVERS = 8;
export const MAX_SOURCES = 30;
export const MAX_SOURCE_LENGTH = 40;

export const DEFAULT_CONFIG = Object.freeze({
  receivers: '',
  sources: DEFAULT_SOURCES.join(', '),
  refresh_interval: '60',
  language: 'fr',
});

const HOSTNAME =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;

/** One entry: `host`, `host:port`, `[v6]`, `[v6]:port`, or a pasted URL. */
export function parseReceiver(raw) {
  let text = String(raw ?? '')
    .trim()
    .replace(/^[a-z]+:\/\//i, '')
    .replace(/\/.*$/, '');
  let port = DEFAULT_PORT;
  const v6 = text.match(/^\[([^\]]+)\](?::(\d+))?$/);
  if (v6) {
    text = v6[1];
    port = v6[2] === undefined ? port : Number(v6[2]);
  } else if ((text.match(/:/g) ?? []).length === 1) {
    port = Number(text.slice(text.indexOf(':') + 1));
    text = text.slice(0, text.indexOf(':'));
  }
  const host = text.toLowerCase();
  if (!(isIP(host) || HOSTNAME.test(host)) || !Number.isInteger(port) || port < 1 || port > 65535) {
    return undefined;
  }
  return { host, port };
}

/** The receivers typed in the configuration, duplicates removed. */
export function parseReceivers(text) {
  const valid = [];
  const invalid = [];
  const dropped = [];
  for (const raw of String(text ?? '').split(/[\s,;]+/)) {
    if (!raw) {
      continue;
    }
    const receiver = parseReceiver(raw);
    if (!receiver) {
      invalid.push(raw.slice(0, 60));
    } else if (
      !valid.some((other) => other.host === receiver.host && other.port === receiver.port)
    ) {
      (valid.length < MAX_RECEIVERS ? valid : dropped).push(receiver);
    }
  }
  return { valid, invalid, dropped };
}

/** The source names, as the receiver shows them: separated by commas. */
export function parseSources(text) {
  const names = [];
  for (const raw of String(text ?? '').split(/[,;\n]+/)) {
    const name = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_SOURCE_LENGTH);
    if (name && !names.some((other) => other.toLowerCase() === name.toLowerCase())) {
      names.push(name);
    }
  }
  return names.slice(0, MAX_SOURCES);
}

/** @param {Record<string, unknown>} raw the config returned by the SDK */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const { valid, invalid, dropped } = parseReceivers(source.receivers);
  const sources = parseSources(source.sources);
  return {
    receivers: valid,
    invalidReceivers: invalid,
    droppedReceivers: dropped.map(({ host, port }) =>
      port === DEFAULT_PORT ? host : `${host}:${port}`,
    ),
    sources: sources.length > 0 ? sources : [...DEFAULT_SOURCES],
    refreshSeconds: Number(
      REFRESH_INTERVALS.includes(String(source.refresh_interval))
        ? source.refresh_interval
        : DEFAULT_CONFIG.refresh_interval,
    ),
    language: LANGUAGES.includes(source.language) ? source.language : DEFAULT_CONFIG.language,
  };
}
