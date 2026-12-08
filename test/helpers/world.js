// -----------------------------------------------------------------------------
// A test world: fake receivers on the loopback interface, the SDK's fake
// Gladys, and the integration between them, with short timings.
// -----------------------------------------------------------------------------

import { EventEmitter } from 'node:events';
import net from 'node:net';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createApp } from '../../src/app.js';
import { startFakeAvr } from '../fixtures/fakeAvr.js';

export const FAST = Object.freeze({
  app: { probeMs: 60_000, widgetDebounceMs: 5, widgetMinIntervalMs: 20 },
  client: { connectTimeoutMs: 300, gapMs: 5, lingerMs: 5 },
});

/**
 * Tests never touch the network: only the loopback fakes are dialed, any
 * other address is refused at once, like a receiver off the network.
 */
export function loopbackOnly(port, host) {
  if (host === '127.0.0.1') {
    return net.createConnection({ port, host });
  }
  const socket = new EventEmitter();
  socket.destroy = () => {};
  setImmediate(() =>
    socket.emit(
      'error',
      Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }),
    ),
  );
  return socket;
}

/** Waits until `check()` is truthy (polling), or fails with `what`. */
export async function until(check, what = 'condition', timeoutMs = 3_000) {
  const start = Date.now();
  for (;;) {
    const value = await check();
    if (value) {
      return value;
    }
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Timed out waiting for ${what}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** A logger that records what it is given, by level. */
export function recordingLogger() {
  const lines = { debug: [], info: [], warn: [], error: [] };
  const logger = Object.fromEntries(
    Object.keys(lines).map((level) => [level, (...args) => lines[level].push(args.join(' '))]),
  );
  logger.lines = lines;
  return logger;
}

/**
 * @param {object} options
 * @param {number} [options.count] fake receivers
 * @param {object} [options.config] configuration overrides
 * @param {boolean} [options.create] the user adds every discovered device
 * @param {string[]} [options.extra] entries added to the `receivers` field
 */
export async function createWorld({
  count = 1,
  config = {},
  create = true,
  extra = [],
  appTimings = {},
  clientTimings = {},
} = {}) {
  const fakes = [];
  for (let i = 0; i < count; i += 1) {
    fakes.push(await startFakeAvr());
  }
  const logger = recordingLogger();
  const receivers = [...fakes.map((fake) => `127.0.0.1:${fake.port}`), ...extra].join(', ');
  const gladys = createFakeGladys({ config: { receivers, language: 'en', ...config } });
  const app = createApp(gladys, {
    logger,
    timings: { ...FAST.app, ...appTimings },
    clientTimings: { ...FAST.client, ...clientTimings },
    connect: loopbackOnly,
    powerOnDelayMs: 10,
  });
  await gladys.connect();
  await until(
    () => gladys.fake.discoveredDevices.length === count + extra.length,
    'the discovered devices',
  );
  await until(
    () => app.config.receivers.every((receiver) => app.stateOf(receiver).reachable !== undefined),
    'the first reachability check',
  );
  if (create) {
    for (const device of gladys.fake.discoveredDevices) {
      await gladys.fake.deviceCreated(device);
    }
  }
  const world = {
    fakes,
    fake: fakes[0],
    gladys,
    app,
    logger,
    device: (index = 0) => gladys.fake.discoveredDevices[index],
    feature: (key, index = 0) =>
      world.device(index).features.find((f) => f.external_id.endsWith(`:${key}`)),
    state: (key, index = 0) => gladys.fake.lastState(world.feature(key, index).external_id),
    async close() {
      app.stop();
      await gladys.disconnect();
      for (const fake of fakes) {
        await fake.close();
      }
    },
  };
  return world;
}
