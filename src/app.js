// -----------------------------------------------------------------------------
// The integration: the SDK handlers around the receivers of the
// configuration. `createApp` takes the Gladys client (the real one, or the
// SDK's fake Gladys in the tests), and optionally the socket factory, the
// timers and shorter timings.
//
// What is known of a receiver:
// - `reachable`: it accepts a TCP connection on its port (checked every
//   refresh interval, and by every command);
// - `power` and `source`: the last command sent from Gladys (the protocol
//   reads nothing back). A receiver that leaves the network is shown off.
// -----------------------------------------------------------------------------

import { logger as sdkLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { failureOf } from './errors.js';
import {
  FEATURES,
  buildDevices,
  deviceName,
  featureOf,
  idsOf,
  platformIdOf,
  receiverOf,
} from './devices.js';
import { AvrError, probe, sendCommands } from './hk/client.js';
import { DEFAULT_PORT, KEYS, SOURCE_COMMAND } from './hk/protocol.js';
import { ActionFailure, CHECK, ERRORS, STATUS, localized, t } from './i18n.js';
import { SCENE_ACTIONS, SCENE_TRIGGER_KEYS } from './scenes.js';
import { WIDGETS, WIDGET_KEY } from './widgets.js';

export const APP_TIMINGS = Object.freeze({
  /** Unchanged values re-sent once this old (Gladys flags 48 h without value). */
  heartbeatMs: 6 * 3_600_000,
  /** Pushes coalesced before a widget nudge; the core keeps 1 nudge per 10 s. */
  widgetDebounceMs: 500,
  widgetMinIntervalMs: 10_000,
  /** Overrides the refresh interval of the configuration (tests). */
  probeMs: undefined,
});

/** Failed checks in a row before a reachable receiver is declared lost. */
export const LOST_AFTER_FAILURES = 2;

/**
 * How long a device command waits for the commands before it: the core
 * acknowledges a device command within 5 s, connect timeout included.
 */
export const DEVICE_QUEUE_WAIT_MS = 1_200;

const realTimers = Object.freeze({
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (timer) => clearTimeout(timer),
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (timer) => clearInterval(timer),
  now: () => Date.now(),
});

export function createApp(gladys, options = {}) {
  const log = options.logger ?? sdkLogger;
  const timers = options.timers ?? realTimers;
  const timings = { ...APP_TIMINGS, ...options.timings };
  const clientOptions = { connect: options.connect, timings: options.clientTimings, timers };
  const ctx = {
    gladys,
    log,
    timers,
    config: normalizeConfig(),
    /** platformId -> { reachable, failures, power, source, queue } */
    states: new Map(),
    probeTimer: undefined,
    widgetTimer: undefined,
    widgetLastAt: undefined,
    stopped: false,
    /** Pause of `select_source` after power-on (tests shorten it). */
    powerOnDelayMs: options.powerOnDelayMs,
  };

  const stateOf = (receiver) => {
    const id = platformIdOf(receiver);
    if (!ctx.states.has(id)) {
      ctx.states.set(id, {
        reachable: undefined,
        failures: 0,
        power: undefined,
        source: undefined,
        queue: Promise.resolve(),
        pending: 0,
      });
    }
    return ctx.states.get(id);
  };

  const createdIds = () => new Set((gladys.devices ?? []).map((device) => device.external_id));

  /** The name the user gave the device in Gladys, or the built one. */
  const nameOf = (receiver) =>
    (gladys.devices ?? []).find((device) => device.external_id === idsOf(gladys, receiver).device)
      ?.name ?? deviceName(receiver);

  // --- Publications ----------------------------------------------------------

  async function publishDevices() {
    await gladys.publishDiscoveredDevices(buildDevices(gladys, ctx.config));
  }

  /** Publishes the changed (or old) states of the receivers the user added. */
  async function publishStates(receivers = ctx.config.receivers) {
    const created = createdIds();
    const states = [];
    for (const receiver of receivers) {
      const ids = idsOf(gladys, receiver);
      if (!created.has(ids.device)) {
        continue;
      }
      const state = stateOf(receiver);
      if (typeof state.power === 'boolean') {
        states.push({
          device_feature_external_id: ids.feature(FEATURES.POWER),
          state: state.power ? 1 : 0,
        });
      }
      if (state.source) {
        states.push({
          device_feature_external_id: ids.feature(FEATURES.SOURCE),
          text: state.source,
        });
      }
    }
    if (states.length > 0) {
      await gladys.publishChangedStates(states, { heartbeat: timings.heartbeatMs });
    }
  }

  const publishLater = (receivers) =>
    publishStates(receivers).catch((err) => log.warn(`State publication failed: ${err.message}`));

  async function publishTransports() {
    const created = createdIds();
    const entries = ctx.config.receivers
      .filter((receiver) => created.has(idsOf(gladys, receiver).device))
      .filter((receiver) => typeof stateOf(receiver).reachable === 'boolean')
      .map((receiver) => ({
        external_id: idsOf(gladys, receiver).device,
        transport: stateOf(receiver).reachable ? 'local' : 'unreachable',
      }));
    if (entries.length > 0) {
      await gladys.publishTransports(entries);
    }
  }

  /**
   * Widget nudge, debounced, and never closer than the core's window (it
   * keeps the first nudge of each 10 s and drops the others).
   */
  function refreshWidget() {
    if (ctx.widgetTimer || ctx.stopped) {
      return;
    }
    const wait = Math.max(
      timings.widgetDebounceMs,
      ctx.widgetLastAt === undefined
        ? 0
        : ctx.widgetLastAt + timings.widgetMinIntervalMs - timers.now(),
    );
    ctx.widgetTimer = timers.setTimeout(() => {
      ctx.widgetTimer = undefined;
      ctx.widgetLastAt = timers.now();
      gladys.requestWidgetRefresh(WIDGET_KEY);
    }, wait);
  }

  // --- Reachability ------------------------------------------------------------

  const isConfigured = (receiver) =>
    ctx.config.receivers.some((other) => platformIdOf(other) === platformIdOf(receiver));

  function markReachable(receiver, reachable) {
    // A command or check still running when the configuration dropped it.
    if (ctx.stopped || !isConfigured(receiver)) {
      return;
    }
    const state = stateOf(receiver);
    const before = state.reachable;
    if (reachable) {
      state.failures = 0;
    } else {
      state.failures += 1;
      // A reachable receiver is declared lost after two failures in a row (a
      // single timeout on Wi-Fi is not a departure).
      if (before === true && state.failures < LOST_AFTER_FAILURES) {
        return;
      }
    }
    if (before === reachable) {
      return;
    }
    state.reachable = reachable;
    const where = `${receiver.host}:${receiver.port}`;
    if (reachable) {
      log.info(
        `${before === false ? 'Receiver back on the network' : 'Receiver reachable'} (${where})`,
      );
    } else {
      log.info(`Receiver not reachable (${where}): off, in standby or off the network`);
      // A receiver on is always on the network: it is off (or unplugged).
      state.power = false;
    }
    if (before !== undefined) {
      gladys
        .publishSceneEvent('connection_changed', {
          device: idsOf(gladys, receiver).device,
          status: reachable ? 'restored' : 'lost',
          name: nameOf(receiver),
        })
        .catch((err) => log.warn(`Scene event failed: ${err.message}`));
    }
    publishLater([receiver]);
    publishTransports().catch(() => {});
    refreshWidget();
  }

  /**
   * Runs `task` after the previous ones of the receiver: one connection at a
   * time (the receiver serves one client; hkavr keeps a single socket).
   */
  function queued(receiver, task) {
    const state = stateOf(receiver);
    state.pending += 1;
    const run = state.queue.then(task).finally(() => {
      state.pending -= 1;
    });
    state.queue = run.catch(() => {});
    return run;
  }

  /** Checks one receiver, in its queue; true if it accepts a connection. */
  async function check(receiver) {
    const reachable = await queued(receiver, () => probe(receiver, clientOptions));
    markReachable(receiver, reachable);
    return reachable;
  }

  async function probeAll() {
    await Promise.all(
      ctx.config.receivers.map((receiver) =>
        // A burst under way already tells whether the receiver is there.
        stateOf(receiver).pending > 0 ? undefined : check(receiver),
      ),
    );
    await publishLater();
  }

  function startProbing() {
    timers.clearInterval(ctx.probeTimer);
    ctx.probeTimer = undefined;
    if (ctx.config.receivers.length === 0 || ctx.stopped) {
      return;
    }
    const every = timings.probeMs ?? ctx.config.refreshSeconds * 1000;
    ctx.probeTimer = timers.setInterval(() => {
      probeAll().catch((err) => log.warn(`Reachability check failed: ${err.message}`));
    }, every);
    probeAll().catch((err) => log.warn(`Reachability check failed: ${err.message}`));
  }

  async function applyConfig(raw) {
    const previous = ctx.config;
    ctx.config = normalizeConfig(raw);
    const kept = new Set(ctx.config.receivers.map(platformIdOf));
    for (const id of ctx.states.keys()) {
      if (!kept.has(id)) {
        ctx.states.delete(id);
      }
    }
    if (ctx.config.invalidReceivers.length > 0) {
      log.warn(`Ignored entries, not an address: ${ctx.config.invalidReceivers.join(', ')}`);
    }
    if (ctx.config.droppedReceivers.length > 0) {
      log.warn(
        `Only ${ctx.config.receivers.length} receivers are handled; ignored: ${ctx.config.droppedReceivers.join(', ')}`,
      );
    }
    if (ctx.config.receivers.length === 0) {
      log.info('No receiver configured yet');
      await gladys.setConnectionStatus(false, localized(STATUS.noReceiver));
    } else {
      // The integration works even with every receiver in standby (off the
      // network on most models): their reachability is a device matter.
      await gladys.setConnectionStatus(true);
    }
    await publishDevices();
    const same =
      previous.refreshSeconds === ctx.config.refreshSeconds &&
      JSON.stringify(previous.receivers) === JSON.stringify(ctx.config.receivers);
    if (!same || !ctx.probeTimer) {
      startProbing();
    }
  }

  // --- Commands --------------------------------------------------------------

  /**
   * Sends commands to a receiver, one burst at a time per receiver. Updates
   * the reachability, throws an AvrError when the receiver is not reachable.
   */
  function send(receiver, commands) {
    return queued(receiver, async () => {
      try {
        await sendCommands(receiver, commands, {
          ...clientOptions,
          onData: (data) => log.debug(`< ${receiver.host}: ${data.toString('utf8').slice(0, 300)}`),
        });
      } catch (err) {
        markReachable(receiver, false);
        throw err instanceof AvrError ? err : new AvrError('unreachable', err);
      }
      markReachable(receiver, true);
    });
  }

  /** Waits (shortly) for the commands before a device command, or refuses it. */
  async function waitIdle(receiver) {
    const state = stateOf(receiver);
    // Off the network: no wait for a check that is timing out, the command
    // fails on its own with the right message.
    if (state.pending === 0 || state.reachable === false) {
      return;
    }
    let timer;
    const late = new Promise((resolve) => {
      timer = timers.setTimeout(resolve, DEVICE_QUEUE_WAIT_MS);
    });
    await Promise.race([state.queue, late]);
    timers.clearTimeout(timer);
    if (state.pending > 0) {
      throw new AvrError('busy');
    }
  }

  /** Presses a remote key `times` times; follows the power for the power keys. */
  async function press(receiver, key, times = 1) {
    const command = KEYS[key];
    if (!command) {
      throw new AvrError('unknown_key');
    }
    await send(
      receiver,
      Array.from({ length: times }, () => ({ command })),
    );
    if (key === 'power_on' || key === 'power_off') {
      stateOf(receiver).power = key === 'power_on';
      publishLater([receiver]);
      refreshWidget();
    }
  }

  /** Selects a source by its name, as the receiver shows it. */
  async function selectSource(receiver, name) {
    await send(receiver, [{ command: SOURCE_COMMAND, para: name }]);
    stateOf(receiver).source = name;
    publishLater([receiver]);
    refreshWidget();
  }

  async function setValue(device, feature, value) {
    const target = featureOf(gladys, ctx.config, feature.external_id);
    if (!target) {
      throw new Error(`Unknown feature ${feature.external_id}`);
    }
    const { receiver, key } = target;
    try {
      await waitIdle(receiver);
      switch (key) {
        case FEATURES.POWER:
          await press(receiver, Number(value) === 1 ? 'power_on' : 'power_off');
          break;
        case FEATURES.VOLUME_UP:
          await press(receiver, 'volume_up');
          break;
        case FEATURES.VOLUME_DOWN:
          await press(receiver, 'volume_down');
          break;
        case FEATURES.MUTE:
          await press(receiver, 'mute_toggle');
          break;
        case FEATURES.SOURCE: {
          const name = String(value ?? '').trim();
          if (!name) {
            throw new AvrError('no_source');
          }
          await selectSource(receiver, name);
          break;
        }
        default:
          throw new AvrError('invalid');
      }
    } catch (err) {
      // Show the last known value again (the slider or switch moved).
      gladys.forgetPublishedStates(idsOf(gladys, receiver).device);
      publishLater([receiver]);
      const code = err instanceof AvrError ? err.code : 'unreachable';
      throw new Error(t(ERRORS[code] ?? ERRORS.unreachable, ctx.config.language), { cause: err });
    }
    log.info(`Command: ${key} = ${value} (${receiver.host})`);
  }

  async function checkConnection() {
    const { receivers, invalidReceivers } = ctx.config;
    if (receivers.length === 0) {
      throw new ActionFailure(localized(ERRORS.no_receiver));
    }
    const results = await Promise.all(
      receivers.map(async (receiver) => ({ receiver, reachable: await check(receiver) })),
    );
    const down = results
      .filter((result) => !result.reachable)
      .map(({ receiver }) =>
        receiver.port === DEFAULT_PORT ? receiver.host : `${receiver.host}:${receiver.port}`,
      )
      .join(', ');
    const ok = results.filter((result) => result.reachable).length;
    const text = localized(CHECK.result, ok, receivers.length, down);
    if (invalidReceivers.length > 0) {
      const extra = localized(CHECK.invalid, invalidReceivers.join(', ').slice(0, 80));
      for (const language of Object.keys(text)) {
        text[language] = `${text[language]} ${extra[language]}`;
      }
    }
    if (ok === 0) {
      throw new ActionFailure(text);
    }
    log.info(`Connection test: ${ok}/${receivers.length} reachable`);
    return text;
  }

  // --- Registration ----------------------------------------------------------

  function requireReceiver(deviceExternalId) {
    if (ctx.config.receivers.length === 0) {
      throw new ActionFailure(localized(ERRORS.no_receiver));
    }
    const receiver = receiverOf(gladys, ctx.config, deviceExternalId);
    if (!receiver) {
      throw new ActionFailure(localized(ERRORS.unknown_device));
    }
    return receiver;
  }

  const api = {
    ctx,
    get config() {
      return ctx.config;
    },
    stateOf,
    nameOf,
    requireReceiver,
    press,
    selectSource,
    probeAll,
    refreshWidget,
    publishStates,
    stop() {
      ctx.stopped = true;
      timers.clearInterval(ctx.probeTimer);
      timers.clearTimeout(ctx.widgetTimer);
      ctx.probeTimer = undefined;
      ctx.widgetTimer = undefined;
    },
  };

  gladys.onScanRequest(() => publishDevices());
  gladys.onSetValue((device, feature, value) => setValue(device, feature, value));
  gladys.onDeviceCreated(async (device) => {
    gladys.forgetPublishedStates(device.external_id);
    const receiver = receiverOf(gladys, ctx.config, device.external_id);
    if (receiver) {
      await publishStates([receiver]);
    }
    await publishTransports();
    refreshWidget();
  });
  gladys.onDeviceUpdated(async () => refreshWidget());
  gladys.onDeviceDeleted(async () => refreshWidget());
  gladys.onConfigUpdated((config) => applyConfig(config));
  gladys.onAction('check_connection', () =>
    checkConnection().catch((err) => Promise.reject(failureOf(err))),
  );

  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(api, fields));
  }
  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(api, request));
    gladys.onWidgetAction(key, (actionKey, params, context) =>
      widget.action(api, actionKey, params, context),
    );
  }

  gladys.on('connected', async () => {
    try {
      await applyConfig(await gladys.getConfig());
      await publishTransports();
    } catch (err) {
      log.error(`Initialization failed: ${err.message}`);
    }
  });

  return api;
}

export { SCENE_TRIGGER_KEYS };
