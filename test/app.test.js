// The integration end to end: fake receivers <-> the app <-> the SDK's fake
// Gladys. Commands, assumed states, reachability, scenes, widget, logs.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, until } from './helpers/world.js';

test('the device: power switch, volume and mute push buttons, source list', async () => {
  const world = await createWorld({ config: { sources: 'Disc, Cable Sat, Source A' } });
  try {
    const device = world.device();
    assert.match(device.external_id, /:avr:127\.0\.0\.1-\d+$/);
    assert.equal(device.should_poll, false);
    assert.deepEqual(
      device.features.map((f) => `${f.category}/${f.type}`),
      [
        'television/binary',
        'television/volume-down',
        'television/volume-up',
        'television/volume-mute',
        'text/select',
      ],
    );
    // Nothing is read back from the receiver.
    assert.ok(device.features.every((f) => f.has_feedback === false && f.read_only === false));
    assert.deepEqual(
      world.feature('source').supported_options.map((o) => o.value),
      ['Disc', 'Cable Sat', 'Source A'],
    );
    assert.deepEqual(
      device.features.map((f) => f.name),
      ['Power', 'Volume down', 'Volume up', 'Mute (toggle)', 'Source'],
    );
  } finally {
    await world.close();
  }
});

test('commands from the device page reach the receiver; power and source are kept', async () => {
  const world = await createWorld();
  try {
    const { gladys, fake } = world;
    const device = world.device();
    const set = (key, value) => gladys.fake.setValue(device, world.feature(key), value);

    assert.equal((await set('power', 1)).success, true);
    assert.equal((await set('volume_up', 1)).success, true);
    assert.equal((await set('volume_down', 1)).success, true);
    assert.equal((await set('mute', 1)).success, true);
    assert.equal((await set('source', 'Cable Sat')).success, true);
    assert.deepEqual(fake.names, [
      'power-on',
      'volume-up',
      'volume-down',
      'mute-toggle',
      'source-selection',
    ]);
    assert.ok(fake.received.every((request) => request.zone === 'Main Zone'));
    assert.equal(fake.received.at(-1).para, 'Cable Sat');
    await until(() => world.state('source') === 'Cable Sat', 'the source state');
    assert.equal(world.state('power'), 1);
    // Push buttons carry no state.
    assert.equal(world.state('volume_up'), undefined);

    assert.equal((await set('power', 0)).success, true);
    assert.equal(fake.names.at(-1), 'power-off');
    await until(() => world.state('power') === 0, 'the power state');
    assert.ok(world.logger.lines.info.some((line) => line.startsWith('Command: power = 0')));
  } finally {
    await world.close();
  }
});

test('a receiver off the network: red command, shown off, lost then restored', async () => {
  const world = await createWorld();
  try {
    const { gladys, fake, app } = world;
    const device = world.device();
    await gladys.fake.setValue(device, world.feature('power'), 1);
    await until(() => world.state('power') === 1, 'power on');

    await fake.goOffline();
    const ack = await gladys.fake.setValue(device, world.feature('volume_up'), 1);
    assert.equal(ack.success, false);
    assert.match(JSON.stringify(ack.error), /does not accept the connection/);
    // One failure is not a departure (Wi-Fi hiccup)...
    assert.equal(app.stateOf(app.config.receivers[0]).reachable, true);
    // ...the second one is.
    await app.probeAll();
    await until(() => world.state('power') === 0, 'shown off');
    assert.deepEqual(gladys.fake.sceneEvents.at(-1), {
      key: 'connection_changed',
      data: { device: device.external_id, status: 'lost', name: device.name },
    });
    assert.equal(gladys.fake.transports.at(-1).transport, 'unreachable');
    assert.equal(gladys.fake.connectionStatus.connected, true);

    await fake.goOnline();
    await app.probeAll();
    await until(() => gladys.fake.sceneEvents.length === 2, 'restored');
    assert.equal(gladys.fake.sceneEvents[1].data.status, 'restored');
    assert.equal(gladys.fake.transports.at(-1).transport, 'local');
    // Back on the network says nothing of the power: still the last known.
    assert.equal(world.state('power'), 0);
    assert.equal(
      world.logger.lines.info.filter((line) => line.startsWith('Receiver not reachable')).length,
      1,
    );
  } finally {
    await world.close();
  }
});

test('a device added later receives every known state at once, and the widget is nudged', async () => {
  const world = await createWorld({ create: false });
  try {
    const { gladys, app } = world;
    const receiver = app.config.receivers[0];
    await app.press(receiver, 'power_on');
    await app.selectSource(receiver, 'TV');
    assert.equal(gladys.fake.states.length, 0);
    const before = gladys.fake.widgetRefreshes.length;
    await gladys.fake.deviceCreated(world.device());
    assert.equal(world.state('power'), 1);
    assert.equal(world.state('source'), 'TV');
    await until(() => gladys.fake.widgetRefreshes.length > before, 'a widget nudge');
    assert.equal(gladys.fake.widgetRefreshes.at(-1), 'receiver');
  } finally {
    await world.close();
  }
});

test('no receiver configured: a clear status, the test action fails in red', async () => {
  const world = await createWorld({ count: 0 });
  try {
    const { gladys } = world;
    assert.equal(gladys.fake.connectionStatus.connected, false);
    assert.match(gladys.fake.connectionStatus.message.fr, /adresse IP/);
    const ack = await gladys.fake.action('check_connection');
    assert.equal(ack.success, false);
    assert.match(ack.error.fr, /adresse IP/);
  } finally {
    await world.close();
  }
});

test('Test the connection: green with one receiver up, red with none', async () => {
  const world = await createWorld({ count: 2, extra: ['192.0.2.77'] });
  try {
    const { gladys, fakes } = world;
    let ack = await gladys.fake.action('check_connection');
    assert.equal(ack.success, true);
    assert.match(ack.data.message.en, /^2 of 3 receiver\(s\).*No answer: 192\.0\.2\.77/);
    assert.match(ack.data.message.fr, /2 ampli\(s\) sur 3/);
    for (const fake of fakes) {
      await fake.goOffline();
    }
    ack = await gladys.fake.action('check_connection');
    assert.equal(ack.success, false);
    assert.match(ack.error.fr, /^0 ampli\(s\) sur 3/);
  } finally {
    await world.close();
  }
});

test('scene action press_key: repeated presses, failures in red', async () => {
  const world = await createWorld();
  try {
    const { gladys, fake } = world;
    const device = world.device().external_id;
    let ack = await gladys.fake.sceneAction('press_key', { device, key: 'volume_up', times: 3 });
    assert.equal(ack.success, true);
    assert.deepEqual(ack.data.outputs, { key: 'volume +', times: 3 });
    assert.deepEqual(fake.names, ['volume-up', 'volume-up', 'volume-up']);
    ack = await gladys.fake.sceneAction('press_key', { device, key: 'power_off' });
    assert.equal(ack.success, true);
    await until(() => world.state('power') === 0, 'power off');

    ack = await gladys.fake.sceneAction('press_key', { device, key: 'volume_up', times: 50 });
    assert.equal(ack.success, false);
    assert.equal(ack.error.fr, 'Valeur invalide.');
    ack = await gladys.fake.sceneAction('press_key', { device, key: 'self_destruct' });
    assert.equal(ack.success, false);
    assert.equal(ack.error.fr, 'Touche de télécommande inconnue.');
    ack = await gladys.fake.sceneAction('press_key', { device: 'ext:other:x', key: 'ok' });
    assert.equal(ack.success, false);
    assert.match(ack.error.fr, /Choisissez un ampli Harman Kardon/);
    await fake.goOffline();
    ack = await gladys.fake.sceneAction('press_key', { device, key: 'ok' });
    assert.equal(ack.success, false);
    assert.match(ack.error.fr, /refuse la connexion/);
  } finally {
    await world.close();
  }
});

test('scene action select_source: turns on first, matches the list without case', async () => {
  const world = await createWorld();
  try {
    const { gladys, fake } = world;
    const device = world.device().external_id;
    let ack = await gladys.fake.sceneAction('select_source', {
      device,
      source: ' cable  sat ',
      power_on: true,
    });
    assert.equal(ack.success, true);
    assert.deepEqual(ack.data.outputs, { source: 'Cable Sat' });
    assert.deepEqual(fake.names, ['power-on', 'source-selection']);
    assert.equal(fake.received[1].para, 'Cable Sat');
    // A name outside the list is sent as typed.
    ack = await gladys.fake.sceneAction('select_source', { device, source: 'Source B' });
    assert.equal(ack.success, true);
    assert.equal(fake.received.at(-1).para, 'Source B');
    await until(() => world.state('source') === 'Source B', 'source state');

    ack = await gladys.fake.sceneAction('select_source', { device, source: '  ' });
    assert.equal(ack.success, false);
    assert.equal(ack.error.fr, "Indiquez le nom d'une source.");
    await fake.goOffline();
    ack = await gladys.fake.sceneAction('select_source', { device, source: 'TV' });
    assert.equal(ack.success, false);
    assert.match(ack.error.de, /nimmt keine Verbindung an/);
  } finally {
    await world.close();
  }
});

test('widget: status, buttons, hidden blocks, actions and their failures', async () => {
  const world = await createWorld();
  try {
    const { gladys, fake } = world;
    const device = world.device().external_id;
    const settings = { device, presses: '2' };
    let ack = await gladys.fake.widgetGet('receiver', { settings, language: 'fr' });
    let { components } = ack.data.content;
    assert.equal(components[0].text, world.device().name);
    assert.equal(components[1].items[0].value, 'Joignable');
    assert.deepEqual(
      components.filter((c) => c.type === 'button').map((c) => c.action.key),
      ['power_on', 'volume_down', 'volume_up', 'mute'],
    );

    ack = await gladys.fake.widgetAction('receiver', 'volume_up', {}, { settings });
    assert.equal(ack.success, true);
    assert.equal(ack.data.message.fr, 'Envoyé : volume + ×2.');
    assert.deepEqual(fake.names, ['volume-up', 'volume-up']);
    ack = await gladys.fake.widgetAction('receiver', 'power_on', {}, { settings });
    assert.equal(ack.success, true);

    ack = await gladys.fake.widgetGet('receiver', {
      settings: { ...settings, hidden: ['volume_buttons', 'details'] },
      language: 'de',
    });
    components = ack.data.content.components;
    assert.deepEqual(
      components.map((c) => c.action?.key ?? c.type),
      ['text', 'power_off', 'mute'],
    );
    assert.equal(components[1].label, 'Ausschalten');

    ack = await gladys.fake.widgetGet('receiver', { settings: { device: 'nope' } });
    assert.equal(ack.data.content.components[0].text, 'Receiver not found');

    await fake.goOffline();
    ack = await gladys.fake.widgetAction('receiver', 'mute', {}, { settings });
    assert.equal(ack.success, false);
    assert.match(ack.error.es, /no acepta la conexión/);
    ack = await gladys.fake.widgetAction('receiver', 'explode', {}, { settings });
    assert.equal(ack.success, false);
    assert.equal(ack.error.fr, 'Valeur invalide.');
  } finally {
    await world.close();
  }
});

test('quiet logs: a normal check cycle writes nothing at info', async () => {
  const world = await createWorld({ count: 2 });
  try {
    const before = world.logger.lines.info.length;
    await world.app.probeAll();
    await world.app.probeAll();
    await world.app.publishStates();
    assert.deepEqual(world.logger.lines.info.slice(before), []);
    assert.deepEqual(world.logger.lines.warn, []);
  } finally {
    await world.close();
  }
});

test('the periodic check runs on its own timer', async () => {
  const world = await createWorld({ appTimings: { probeMs: 30 } });
  try {
    const { fake, gladys } = world;
    const connections = fake.connections;
    await until(() => fake.connections >= connections + 2, 'two periodic checks');
    await fake.goOffline();
    await until(
      () => gladys.fake.sceneEvents.some((event) => event.data.status === 'lost'),
      'lost by the timer',
    );
  } finally {
    await world.close();
  }
});

test('a new configuration replaces the receivers and the source list', async () => {
  const world = await createWorld({ count: 2 });
  try {
    const { gladys, fakes } = world;
    await gladys.fake.configUpdated({
      receivers: `127.0.0.1:${fakes[1].port}`,
      sources: 'Disc, TV',
      language: 'fr',
    });
    await until(() => gladys.fake.discoveredDevices.length === 1, 'one device');
    const device = gladys.fake.discoveredDevices[0];
    assert.ok(device.external_id.endsWith(`-${fakes[1].port}`));
    assert.equal(device.features[0].name, 'Marche');
    assert.deepEqual(
      device.features.at(-1).supported_options.map((o) => o.value),
      ['Disc', 'TV'],
    );
  } finally {
    await world.close();
  }
});

test('one connection at a time: a check waits for a burst, a device command refuses to wait long', async () => {
  const world = await createWorld({ clientTimings: { gapMs: 150 } });
  try {
    const { gladys, fake, app } = world;
    const receiver = app.config.receivers[0];
    // What the receiver had received when each connection opened.
    const seenAtConnect = [];
    fake.onConnection = (delta) => {
      if (delta > 0) {
        seenAtConnect.push(fake.received.length);
      }
    };
    const burst = app.press(receiver, 'volume_up', 12);
    await until(() => seenAtConnect.length === 1, 'the burst connected');
    const checking = gladys.fake.action('check_connection');
    const ack = await gladys.fake.setValue(world.device(), world.feature('mute'), 1);
    assert.equal(ack.success, false);
    assert.match(JSON.stringify(ack.error), /still busy/);
    await burst;
    assert.equal((await checking).success, true);
    // The check connected only once the whole burst was delivered.
    assert.deepEqual(seenAtConnect, [0, 12]);
    assert.deepEqual(new Set(fake.names), new Set(['volume-up']));
    assert.equal(fake.names.length, 12);
  } finally {
    await world.close();
  }
});

test('a command still running when its receiver is removed changes nothing', async () => {
  const world = await createWorld({ count: 2, clientTimings: { gapMs: 100 } });
  try {
    const { gladys, fakes, app } = world;
    const removed = app.config.receivers[0];
    const events = gladys.fake.sceneEvents.length;
    const burst = app.press(removed, 'volume_up', 4).catch(() => {});
    await gladys.fake.configUpdated({ receivers: `127.0.0.1:${fakes[1].port}`, language: 'en' });
    await fakes[0].goOffline();
    await burst;
    assert.equal(gladys.fake.sceneEvents.length, events);
    assert.equal(app.ctx.states.size, 1);
  } finally {
    await world.close();
  }
});
