// -----------------------------------------------------------------------------
// The Harman Kardon "HK Remote" protocol (pure): what the official app sends
// to the receiver on TCP port 10025. Reverse-engineered by the community
// (hkavr by Sander Geerts, used by Home Assistant; HKAPI by Karim Geiger):
// an HTTP-like request line, three headers, then an XML body
//
//   POST AVR HTTP/1.1
//   Host: :10025
//   User-Agent: Harman Kardon AVR Remote Controller /2.0
//   Content-Length: <bytes>
//
//   <?xml ...?><harman><avr><common><control>
//     <name>volume-up</name><zone>Main Zone</zone><para></para>
//   </control></common></avr></harman>
//
// The protocol is write-only: the receiver answers none of these commands
// (only `heart-alive`, on some models, with an opaque status).
// -----------------------------------------------------------------------------

export const DEFAULT_PORT = 10025;
export const MAIN_ZONE = 'Main Zone';

/** Remote keys: stable key (manifest, scenes) -> command name on the wire. */
export const KEYS = Object.freeze({
  power_on: 'power-on',
  power_off: 'power-off',
  volume_up: 'volume-up',
  volume_down: 'volume-down',
  mute_toggle: 'mute-toggle',
  sleep: 'sleep',
  play: 'play',
  pause: 'pause',
  previous: 'previous',
  next: 'next',
  reverse: 'reverse',
  forward: 'forward',
  up: 'up',
  down: 'down',
  left: 'left',
  right: 'right',
  ok: 'ok',
  back: 'back',
  home: 'home',
  info: 'info',
  options: 'options',
});

export const SOURCE_COMMAND = 'source-selection';

/**
 * Source names of the on-screen menu (hkavr defaults, plus the HKAPI ones):
 * the receiver matches the name exactly as it shows it.
 */
export const DEFAULT_SOURCES = Object.freeze([
  'Disc',
  'STB',
  'Cable Sat',
  'Media Server',
  'DVR',
  'Radio',
  'TV',
  'USB',
  'Game',
  'Home Network',
  'AUX',
]);

const XML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

export const escapeXml = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => XML_ESCAPES[c]);

/** The XML body of a command. */
export function buildBody(command, para = '', zone = MAIN_ZONE) {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<harman><avr><common><control>' +
    `<name>${escapeXml(command)}</name>` +
    `<zone>${escapeXml(zone)}</zone>` +
    `<para>${escapeXml(para)}</para>` +
    '</control></common></avr></harman>'
  );
}

/** The whole request, as a Buffer (Content-Length counts bytes, not characters). */
export function buildRequest(command, { para = '', zone = MAIN_ZONE, port = DEFAULT_PORT } = {}) {
  const body = Buffer.from(buildBody(command, para, zone), 'utf8');
  const head =
    'POST AVR HTTP/1.1\r\n' +
    `Host: :${port}\r\n` +
    'User-Agent: Harman Kardon AVR Remote Controller /2.0\r\n' +
    `Content-Length: ${body.length}\r\n\r\n`;
  return Buffer.concat([Buffer.from(head, 'latin1'), body]);
}

/**
 * Parses one request from the start of a buffer (used by the fake receiver of
 * the tests, and to read the receiver's rare answers in debug logs).
 * Returns `{ request, rest }`, or undefined while incomplete.
 */
export function parseRequest(buffer) {
  const end = buffer.indexOf('\r\n\r\n');
  if (end < 0) {
    return undefined;
  }
  const head = buffer.subarray(0, end).toString('latin1');
  const [line, ...headerLines] = head.split('\r\n');
  const headers = {};
  for (const header of headerLines) {
    const colon = header.indexOf(':');
    if (colon > 0) {
      headers[header.slice(0, colon).trim().toLowerCase()] = header.slice(colon + 1).trim();
    }
  }
  const length = Number(headers['content-length'] ?? 0);
  if (buffer.length < end + 4 + length) {
    return undefined;
  }
  const body = buffer.subarray(end + 4, end + 4 + length).toString('utf8');
  const tag = (name) => {
    const match = body.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
    return match ? unescapeXml(match[1]) : undefined;
  };
  return {
    request: { line, headers, body, name: tag('name'), zone: tag('zone'), para: tag('para') },
    rest: buffer.subarray(end + 4 + length),
  };
}

const unescapeXml = (text) =>
  text.replace(/&(amp|lt|gt|quot|apos);/g, (_, entity) =>
    entity === 'amp'
      ? '&'
      : entity === 'lt'
        ? '<'
        : entity === 'gt'
          ? '>'
          : entity === 'quot'
            ? '"'
            : "'",
  );
