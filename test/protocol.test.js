// The HK Remote request, byte for byte, and the transport against the fake
// receiver (refused connection, timeout).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { AvrError, probe, sendCommands } from '../src/hk/client.js';
import { buildBody, buildRequest, escapeXml, parseRequest } from '../src/hk/protocol.js';
import { startFakeAvr } from './fixtures/fakeAvr.js';

const FAST = { connectTimeoutMs: 300, gapMs: 5, lingerMs: 5 };

test('a command is the request the HK Remote app sends (hkavr, HKAPI)', () => {
  const request = buildRequest('volume-up').toString('utf8');
  const body =
    '<?xml version="1.0" encoding="UTF-8"?><harman><avr><common><control>' +
    '<name>volume-up</name><zone>Main Zone</zone><para></para>' +
    '</control></common></avr></harman>';
  assert.equal(
    request,
    'POST AVR HTTP/1.1\r\nHost: :10025\r\nUser-Agent: Harman Kardon AVR Remote Controller /2.0\r\n' +
      `Content-Length: ${body.length}\r\n\r\n${body}`,
  );
});

test('the source goes in <para>, escaped, and Content-Length counts bytes', () => {
  assert.match(buildBody('source-selection', 'Cable Sat'), /<para>Cable Sat<\/para>/);
  assert.equal(escapeXml('A&B <TV> "x"'), 'A&amp;B &lt;TV&gt; &quot;x&quot;');
  const request = buildRequest('source-selection', { para: 'Télé & Co', port: 10026 });
  const { request: parsed, rest } = parseRequest(request);
  assert.equal(parsed.para, 'Télé & Co');
  assert.equal(parsed.zone, 'Main Zone');
  assert.equal(parsed.headers.host, ':10026');
  assert.equal(Number(parsed.headers['content-length']), Buffer.byteLength(parsed.body));
  assert.equal(rest.length, 0);
  assert.equal(parseRequest(request.subarray(0, request.length - 1)), undefined);
});

test('a burst goes over one connection, in order', async () => {
  const fake = await startFakeAvr();
  try {
    const target = { host: '127.0.0.1', port: fake.port };
    await sendCommands(
      target,
      [{ command: 'volume-up' }, { command: 'volume-up' }, { command: 'mute-toggle' }],
      { timings: FAST },
    );
    assert.deepEqual(fake.names, ['volume-up', 'volume-up', 'mute-toggle']);
    assert.equal(fake.connections, 1);
    assert.equal(await probe(target, { timings: FAST }), true);
  } finally {
    await fake.close();
  }
});

test('the answer of heart-alive reaches onData', async () => {
  const fake = await startFakeAvr();
  try {
    const chunks = [];
    await sendCommands({ host: '127.0.0.1', port: fake.port }, [{ command: 'heart-alive' }], {
      timings: { ...FAST, lingerMs: 100 },
      onData: (data) => chunks.push(data.toString()),
    });
    assert.match(chunks.join(''), /<status><name>heart-alive<\/name>/);
  } finally {
    await fake.close();
  }
});

test('a receiver off the network: refused connection, then a silent one (timeout)', async () => {
  const fake = await startFakeAvr();
  const target = { host: '127.0.0.1', port: fake.port };
  await fake.goOffline();
  await assert.rejects(
    sendCommands(target, [{ command: 'power-on' }], { timings: FAST }),
    (err) => err instanceof AvrError && err.code === 'unreachable',
  );
  assert.equal(await probe(target, { timings: FAST }), false);

  // A host that never answers the SYN.
  const silent = () => Object.assign(new EventEmitter(), { destroy() {} });
  const started = Date.now();
  await assert.rejects(
    sendCommands(target, [{ command: 'power-on' }], {
      timings: { ...FAST, connectTimeoutMs: 50 },
      connect: silent,
    }),
    (err) => err.code === 'unreachable' && err.cause.message === 'ETIMEDOUT',
  );
  assert.ok(Date.now() - started < 1_000);
});
