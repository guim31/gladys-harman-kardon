// -----------------------------------------------------------------------------
// The dashboard widget `receiver`: a remote for one receiver. What is known
// (on the network or not, last power and source commands) and the everyday
// buttons: power, volume down / up (1 to 5 presses), mute. Every block can be
// hidden from the settings. Texts pre-localized from the request `language`.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { LANGUAGES } from './config.js';
import { failureOf } from './errors.js';
import { ActionFailure, ERRORS, KEY_NAMES, TOAST, WIDGET_TEXT, localized, t } from './i18n.js';

export const WIDGET_KEY = 'receiver';

export const PRESSES = Object.freeze(['1', '2', '3', '5']);
export const DEFAULT_PRESSES = '1';

/** Blocks a user can hide (`hidden` setting). */
export const HIDEABLE = Object.freeze(['details', 'power_button', 'volume_buttons', 'mute_button']);

/** Widget button -> remote key. */
const BUTTON_KEYS = Object.freeze({
  power_on: 'power_on',
  power_off: 'power_off',
  volume_down: 'volume_down',
  volume_up: 'volume_up',
  mute: 'mute_toggle',
});

const pressesOf = (settings) =>
  Number(PRESSES.includes(String(settings?.presses)) ? settings.presses : DEFAULT_PRESSES);

const hiddenOf = (settings) =>
  new Set(Array.isArray(settings?.hidden) ? settings.hidden.map(String) : []);

const clip = (text, max = 40) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export function widgetContent(app, { settings = {}, language = 'en' } = {}) {
  const lang = LANGUAGES.includes(language) ? language : 'en';
  const w = (key) => t(WIDGET_TEXT[key], lang);
  const receiver = safeReceiver(app, settings.device);
  if (!receiver) {
    return {
      ttl_seconds: 300,
      components: [{ type: 'text', variant: 'caption', text: w('missing') }],
    };
  }
  const state = app.stateOf(receiver);
  const hidden = hiddenOf(settings);
  const components = [{ type: 'text', variant: 'heading', text: clip(app.nameOf(receiver)) }];

  if (!hidden.has('details')) {
    const network =
      state.reachable === undefined
        ? { value: w('checking'), color: WIDGET_COLORS.NEUTRAL }
        : state.reachable
          ? { value: w('reachable'), color: WIDGET_COLORS.SUCCESS }
          : { value: w('unreachable'), color: WIDGET_COLORS.WARNING };
    const items = [{ label: w('network'), icon: 'wifi', ...network }];
    if (typeof state.power === 'boolean') {
      items.push({
        label: w('lastCommand'),
        icon: 'power',
        value: state.power ? w('on') : w('off'),
      });
    }
    if (state.source) {
      items.push({ label: w('source'), icon: 'log-in', value: clip(state.source) });
    }
    components.push({ type: 'status', items });
  }

  if (!hidden.has('power_button')) {
    const on = state.power === true;
    components.push({
      type: 'button',
      label: on ? w('turnOff') : w('turnOn'),
      icon: 'power',
      style: 'secondary',
      action: { key: on ? 'power_off' : 'power_on' },
    });
  }
  if (!hidden.has('volume_buttons')) {
    components.push(
      {
        type: 'button',
        label: w('down'),
        icon: 'volume-1',
        style: 'secondary',
        action: { key: 'volume_down' },
      },
      {
        type: 'button',
        label: w('up'),
        icon: 'volume-2',
        style: 'secondary',
        action: { key: 'volume_up' },
      },
    );
  }
  if (!hidden.has('mute_button')) {
    components.push({
      type: 'button',
      label: w('mute'),
      icon: 'volume-x',
      style: 'secondary',
      action: { key: 'mute' },
    });
  }
  return { ttl_seconds: 60, components };
}

function safeReceiver(app, deviceExternalId) {
  try {
    return app.requireReceiver(deviceExternalId);
  } catch {
    return undefined;
  }
}

export async function widgetAction(app, actionKey, params, { settings = {} } = {}) {
  const receiver = app.requireReceiver(settings.device);
  const key = BUTTON_KEYS[actionKey];
  if (!key) {
    throw new ActionFailure(localized(ERRORS.invalid));
  }
  const times = actionKey === 'volume_down' || actionKey === 'volume_up' ? pressesOf(settings) : 1;
  try {
    await app.press(receiver, key, times);
  } catch (err) {
    throw failureOf(err);
  }
  app.ctx.log.info(`Widget: ${key} x${times} (${receiver.host})`);
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      t(TOAST.sent, language, `${t(KEY_NAMES[key], language)}${times > 1 ? ` ×${times}` : ''}`),
    ]),
  );
}

export const WIDGETS = Object.freeze({
  [WIDGET_KEY]: {
    get: async (app, request) => widgetContent(app, request),
    action: async (app, actionKey, params, context) =>
      widgetAction(app, actionKey, params, context),
  },
});
