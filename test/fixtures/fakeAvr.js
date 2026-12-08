// -----------------------------------------------------------------------------
// A fake Harman Kardon receiver on the loopback interface, faithful to what
// the community captured of the HK Remote protocol (hkavr, HKAPI): it accepts
// TCP connections on its port, reads `POST AVR HTTP/1.1` requests with an XML
// body, answers nothing (except `heart-alive`, as some models do), and keeps
// what it received. `goOffline()` closes the server like a receiver leaving
// the network in standby; `goOnline()` listens again on the same port.
// Runnable standalone: `node test/fixtures/fakeAvr.js [port]`.
// -----------------------------------------------------------------------------

import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { parseRequest } from '../../src/hk/protocol.js';

/**
 * An answer to `heart-alive`, shaped like the status the community reports
 * (HKAPI: "get back some garbage"; the AVR 170 sends nothing). The
 * integration never relies on it: it is only logged at debug level.
 */
const HEART_ALIVE_BODY =
  '<?xml version="1.0" encoding="UTF-8"?><harman><avr><common><status><name>heart-alive</name>' +
  '<zone></zone><para></para></status></common></avr></harman>';
export const HEART_ALIVE_ANSWER = `HTTP/1.1 200 OK\r\nContent-Length: ${Buffer.byteLength(HEART_ALIVE_BODY)}\r\n\r\n${HEART_ALIVE_BODY}`;

export async function startFakeAvr({ port = 0, host = '127.0.0.1' } = {}) {
  const received = [];
  const sockets = new Set();
  let server;
  const fake = {
    received,
    port: undefined,
    connections: 0,
    /** Called with +1 / -1 as connections open and close. */
    onConnection: undefined,
    /** Command names received, in order. */
    get names() {
      return received.map((request) => request.name);
    },
    async goOnline() {
      server = net.createServer((socket) => {
        fake.connections += 1;
        fake.onConnection?.(1);
        sockets.add(socket);
        let buffer = Buffer.alloc(0);
        socket.on('data', (data) => {
          buffer = Buffer.concat([buffer, data]);
          for (let parsed = parseRequest(buffer); parsed; parsed = parseRequest(buffer)) {
            buffer = parsed.rest;
            received.push(parsed.request);
            if (parsed.request.name === 'heart-alive') {
              socket.write(HEART_ALIVE_ANSWER);
            }
          }
        });
        socket.on('error', () => {});
        socket.on('close', () => {
          sockets.delete(socket);
          fake.onConnection?.(-1);
        });
      });
      await new Promise((resolve) => server.listen(fake.port ?? port, host, resolve));
      fake.port = server.address().port;
    },
    async goOffline() {
      for (const socket of sockets) {
        socket.destroy();
      }
      await new Promise((resolve) => server.close(resolve));
    },
    async close() {
      if (server.listening) {
        await fake.goOffline();
      }
    },
  };
  await fake.goOnline();
  return fake;
}

// The test runner also loads this file (`node --test` takes every file under
// test/): never start a receiver then.
if (
  !process.env.NODE_TEST_CONTEXT &&
  process.argv[1] &&
  fileURLToPath(import.meta.url) === process.argv[1]
) {
  const host = process.argv[3] ?? '127.0.0.1';
  const fake = await startFakeAvr({ port: Number(process.argv[2] ?? 10025), host });
  console.log(`Fake Harman Kardon receiver on ${host}:${fake.port}`);
  setInterval(() => {
    while (fake.received.length > 0) {
      const request = fake.received.shift();
      console.log(`${request.name} ${request.zone} ${request.para}`);
    }
  }, 200);
}
