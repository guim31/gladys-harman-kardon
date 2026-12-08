import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, parseReceiver, parseReceivers, parseSources } from '../src/config.js';
import { DEFAULT_SOURCES } from '../src/hk/protocol.js';

test('receivers: addresses, ports, pasted URLs, duplicates and junk', () => {
  assert.deepEqual(parseReceiver('192.0.2.10'), { host: '192.0.2.10', port: 10025 });
  assert.deepEqual(parseReceiver('192.0.2.10:10026'), { host: '192.0.2.10', port: 10026 });
  assert.deepEqual(parseReceiver('http://AVR.local:10025/'), { host: 'avr.local', port: 10025 });
  assert.deepEqual(parseReceiver('[2001:db8::1]:9000'), { host: '2001:db8::1', port: 9000 });
  assert.deepEqual(parseReceiver('2001:db8::1'), { host: '2001:db8::1', port: 10025 });
  assert.equal(parseReceiver('192.0.2.10:99999'), undefined);
  assert.equal(parseReceiver('not an address!'), undefined);
  const { valid, invalid } = parseReceivers('192.0.2.10, 192.0.2.10;192.0.2.11\nfoo_bar');
  assert.deepEqual(
    valid.map((r) => r.host),
    ['192.0.2.10', '192.0.2.11'],
  );
  assert.deepEqual(invalid, ['foo_bar']);
});

test('sources: trimmed, de-duplicated without case, default list when empty', () => {
  assert.deepEqual(parseSources(' Disc ,disc, Cable   Sat,, Source A '), [
    'Disc',
    'Cable Sat',
    'Source A',
  ]);
  assert.deepEqual(normalizeConfig({ sources: ' , ' }).sources, [...DEFAULT_SOURCES]);
});

test('defaults and bad values', () => {
  const config = normalizeConfig(undefined);
  assert.deepEqual(config.receivers, []);
  assert.equal(config.refreshSeconds, 60);
  assert.equal(config.language, 'fr');
  const other = normalizeConfig({ refresh_interval: '7', language: 'it' });
  assert.equal(other.refreshSeconds, 60);
  assert.equal(other.language, 'fr');
  assert.equal(normalizeConfig({ refresh_interval: '300' }).refreshSeconds, 300);
});
