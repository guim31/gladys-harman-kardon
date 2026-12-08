// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`) and the scene trigger the code
// fires (manifest `scene_triggers`).
//
// - `press_key`: any key of the HK Remote app (power, volume, mute, sleep,
//   transport, menu navigation), pressed 1 to 20 times: "volume +5 steps" is
//   the only way to change the volume by a known amount.
// - `select_source`: a source by its name, any name the receiver shows (not
//   only those of the list), optionally after turning the receiver on.
// - trigger `connection_changed`: the receiver left the network (most models
//   do in standby) or came back. Fired in src/app.js.
// -----------------------------------------------------------------------------

import { failureOf } from './errors.js';
import { matchSource } from './devices.js';
import { KEYS } from './hk/protocol.js';
import { ActionFailure, ERRORS, KEY_NAMES, localized } from './i18n.js';

export const SCENE_TRIGGER_KEYS = Object.freeze(['connection_changed']);

export const MAX_PRESSES = 20;

/** Pause between power-on and the source, for the receiver to boot. */
export const POWER_ON_DELAY_MS = 5_000;

const sleep = (app, ms) => new Promise((resolve) => app.ctx.timers.setTimeout(resolve, ms));

function pressesOf(value) {
  if (value === undefined || value === null || value === '') {
    return 1;
  }
  const number = Number(String(value).replace(',', '.'));
  if (!Number.isInteger(number) || number < 1 || number > MAX_PRESSES) {
    throw new ActionFailure(localized(ERRORS.invalid));
  }
  return number;
}

async function pressKey(app, fields) {
  const receiver = app.requireReceiver(fields.device);
  const key = String(fields.key ?? '');
  if (!Object.hasOwn(KEYS, key)) {
    throw new ActionFailure(localized(ERRORS.unknown_key));
  }
  const times = pressesOf(fields.times);
  try {
    await app.press(receiver, key, times);
  } catch (err) {
    throw failureOf(err);
  }
  app.ctx.log.info(`Scene: ${key} x${times} (${receiver.host})`);
  return { key: KEY_NAMES[key].en, times };
}

const yes = (value) => value === true || value === 'true' || value === 1 || value === '1';

async function selectSource(app, fields) {
  const receiver = app.requireReceiver(fields.device);
  const wanted = String(fields.source ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!wanted) {
    throw new ActionFailure(localized(ERRORS.no_source));
  }
  // The name of the list when it matches (case aside), the typed one otherwise.
  const source = matchSource(app.config.sources, wanted) ?? wanted.slice(0, 40);
  try {
    if (yes(fields.power_on)) {
      await app.press(receiver, 'power_on');
      await sleep(app, app.ctx.powerOnDelayMs ?? POWER_ON_DELAY_MS);
    }
    await app.selectSource(receiver, source);
  } catch (err) {
    throw failureOf(err);
  }
  app.ctx.log.info(`Scene: source ${source} (${receiver.host})`);
  return { source };
}

export const SCENE_ACTIONS = Object.freeze({
  press_key: pressKey,
  select_source: selectSource,
});
