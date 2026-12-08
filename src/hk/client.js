// -----------------------------------------------------------------------------
// TCP transport to one receiver. The receiver acknowledges nothing: a command
// counts as delivered once the receiver accepted the connection and the bytes
// were written. Each burst opens its own short connection (the receiver drops
// idle ones, and some models close the server in standby), and the commands
// of a burst are spaced: the receiver handles them one at a time.
// -----------------------------------------------------------------------------

import net from 'node:net';
import { buildRequest } from './protocol.js';

export const CLIENT_TIMINGS = Object.freeze({
  /** Connection attempt. */
  connectTimeoutMs: 3_000,
  /** Between two commands of a burst (volume steps). */
  gapMs: 300,
  /** Once written, how long the connection stays open for an answer. */
  lingerMs: 400,
});

/** A failure the integration explains to the user (code -> i18n ERRORS). */
export class AvrError extends Error {
  constructor(code, cause) {
    super(code, cause ? { cause } : undefined);
    this.code = code;
  }
}

const defaultConnect = (port, host) => net.createConnection({ port, host });

/** Opens a connection, resolves with the socket once connected. */
function open(host, port, { connect = defaultConnect, timeoutMs, timers = globalThis }) {
  return new Promise((resolve, reject) => {
    const socket = connect(port, host);
    const timer = timers.setTimeout(() => {
      socket.destroy();
      reject(new AvrError('unreachable', new Error('ETIMEDOUT')));
    }, timeoutMs);
    socket.once('connect', () => {
      timers.clearTimeout(timer);
      socket.removeAllListeners('error');
      resolve(socket);
    });
    socket.once('error', (err) => {
      timers.clearTimeout(timer);
      socket.destroy();
      reject(new AvrError('unreachable', err));
    });
  });
}

const sleep = (ms, timers) => new Promise((resolve) => timers.setTimeout(resolve, ms));

/**
 * Sends commands to a receiver over one connection.
 * @param {object} target `{ host, port }`
 * @param {Array<{ command: string, para?: string }>} commands
 * @param {object} [options] `{ connect, timings, timers, onData }`
 */
export async function sendCommands(target, commands, options = {}) {
  const timings = { ...CLIENT_TIMINGS, ...options.timings };
  const timers = options.timers ?? globalThis;
  const socket = await open(target.host, target.port, {
    connect: options.connect,
    timeoutMs: timings.connectTimeoutMs,
    timers,
  });
  let failure;
  socket.on('error', (err) => {
    failure = err;
  });
  socket.on('data', (data) => options.onData?.(data));
  try {
    for (let i = 0; i < commands.length; i += 1) {
      if (i > 0) {
        await sleep(timings.gapMs, timers);
      }
      if (failure || socket.destroyed) {
        throw new AvrError('unreachable', failure);
      }
      const { command, para = '' } = commands[i];
      await new Promise((resolve, reject) => {
        socket.write(buildRequest(command, { para, port: target.port }), (err) =>
          err ? reject(new AvrError('unreachable', err)) : resolve(),
        );
      });
    }
    await sleep(timings.lingerMs, timers);
  } finally {
    socket.end();
    socket.destroy();
  }
}

/** True if the receiver accepts a TCP connection (its network server is up). */
export async function probe(target, options = {}) {
  const timings = { ...CLIENT_TIMINGS, ...options.timings };
  try {
    const socket = await open(target.host, target.port, {
      connect: options.connect,
      timeoutMs: timings.connectTimeoutMs,
      timers: options.timers ?? globalThis,
    });
    socket.destroy();
    return true;
  } catch {
    return false;
  }
}
