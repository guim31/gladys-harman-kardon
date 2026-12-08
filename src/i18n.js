// -----------------------------------------------------------------------------
// Every text the container produces, in the four languages of the Gladys
// interface (German says "du", Spanish "usted"). An entry is a string or a
// function of its arguments, per language.
// -----------------------------------------------------------------------------

import { LANGUAGES } from './config.js';

/** Gladys shows what a handler throws in red, what it resolves in green. */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

/** One language of an entry. */
export function t(entry, language, ...args) {
  const value = entry[language] ?? entry.en;
  return typeof value === 'function' ? value(...args) : value;
}

/** The four languages of an entry: `{ en, fr, de, es }`. */
export const localized = (entry, ...args) =>
  Object.fromEntries(LANGUAGES.map((language) => [language, t(entry, language, ...args)]));

/** Feature names (frozen at creation in Gladys: the `language` of the config). */
export const NAMES = Object.freeze({
  en: {
    power: 'Power',
    volume_down: 'Volume down',
    volume_up: 'Volume up',
    mute: 'Mute (toggle)',
    source: 'Source',
  },
  fr: {
    power: 'Marche',
    volume_down: 'Baisser le volume',
    volume_up: 'Monter le volume',
    mute: 'Sourdine (bascule)',
    source: 'Source',
  },
  de: {
    power: 'Ein/Aus',
    volume_down: 'Leiser',
    volume_up: 'Lauter',
    mute: 'Stumm (umschalten)',
    source: 'Quelle',
  },
  es: {
    power: 'Encendido',
    volume_down: 'Bajar volumen',
    volume_up: 'Subir volumen',
    mute: 'Silencio (alternar)',
    source: 'Fuente',
  },
});

/** Status of the integration (Configuration screen). */
export const STATUS = Object.freeze({
  noReceiver: {
    en: 'Enter the IP address of your receiver in the configuration.',
    fr: "Indiquez l'adresse IP de votre ampli dans la configuration.",
    de: 'Gib die IP-Adresse deines Receivers in der Konfiguration ein.',
    es: 'Indique la dirección IP de su receptor en la configuración.',
  },
  unreachable: {
    en: (names) =>
      `No connection to ${names} on port 10025. Is it on and on the network (some models leave the network in standby)?`,
    fr: (names) =>
      `Pas de connexion à ${names} sur le port 10025. Est-il allumé et sur le réseau (certains modèles le quittent en veille) ?`,
    de: (names) =>
      `Keine Verbindung zu ${names} auf Port 10025. Ist er an und im Netzwerk (manche Modelle verlassen es im Standby)?`,
    es: (names) =>
      `Sin conexión con ${names} en el puerto 10025. ¿Está encendido y en la red (algunos modelos la dejan en reposo)?`,
  },
});

/** Errors of the commands, actions and scene actions. */
export const ERRORS = Object.freeze({
  unreachable: {
    en: 'The receiver does not accept the connection: it is off, in deep standby or off the network.',
    fr: "L'ampli refuse la connexion : il est éteint, en veille profonde ou hors du réseau.",
    de: 'Der Receiver nimmt keine Verbindung an: aus, im Tiefschlaf oder nicht im Netzwerk.',
    es: 'El receptor no acepta la conexión: está apagado, en reposo profundo o fuera de la red.',
  },
  unknown_device: {
    en: 'Choose a Harman Kardon receiver of this integration.',
    fr: 'Choisissez un ampli Harman Kardon de cette intégration.',
    de: 'Wähle einen Harman-Kardon-Receiver dieser Integration.',
    es: 'Elija un receptor Harman Kardon de esta integración.',
  },
  unknown_key: {
    en: 'Unknown remote key.',
    fr: 'Touche de télécommande inconnue.',
    de: 'Unbekannte Fernbedienungstaste.',
    es: 'Tecla del mando desconocida.',
  },
  no_source: {
    en: 'Type the name of a source.',
    fr: "Indiquez le nom d'une source.",
    de: 'Gib den Namen einer Quelle ein.',
    es: 'Indique el nombre de una fuente.',
  },
  invalid: {
    en: 'Invalid value.',
    fr: 'Valeur invalide.',
    de: 'Ungültiger Wert.',
    es: 'Valor no válido.',
  },
  no_receiver: STATUS.noReceiver,
});

/** Messages of the "Test the connection" action. */
export const CHECK = Object.freeze({
  result: {
    en: (ok, total, down) =>
      `${ok} of ${total} receiver(s) accept the connection${down ? `. No answer: ${down}` : ''}.`,
    fr: (ok, total, down) =>
      `${ok} ampli(s) sur ${total} acceptent la connexion${down ? `. Sans réponse : ${down}` : ''}.`,
    de: (ok, total, down) =>
      `${ok} von ${total} Receiver(n) nehmen die Verbindung an${down ? `. Keine Antwort: ${down}` : ''}.`,
    es: (ok, total, down) =>
      `${ok} de ${total} receptor(es) aceptan la conexión${down ? `. Sin respuesta: ${down}` : ''}.`,
  },
  invalid: {
    en: (entries) => `Ignored, not an address: ${entries}.`,
    fr: (entries) => `Ignoré, pas une adresse : ${entries}.`,
    de: (entries) => `Ignoriert, keine Adresse: ${entries}.`,
    es: (entries) => `Ignorado, no es una dirección: ${entries}.`,
  },
});

/** Texts of the dashboard widget (short: rows and buttons). */
export const WIDGET_TEXT = Object.freeze({
  network: { en: 'Network', fr: 'Réseau', de: 'Netzwerk', es: 'Red' },
  reachable: { en: 'Reachable', fr: 'Joignable', de: 'Erreichbar', es: 'Accesible' },
  unreachable: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
  checking: { en: 'Checking…', fr: 'Vérification…', de: 'Prüfung…', es: 'Comprobando…' },
  lastCommand: {
    en: 'Last command',
    fr: 'Dernier ordre',
    de: 'Letzter Befehl',
    es: 'Última orden',
  },
  on: { en: 'On', fr: 'Allumé', de: 'Ein', es: 'Encendido' },
  off: { en: 'Off', fr: 'Éteint', de: 'Aus', es: 'Apagado' },
  source: { en: 'Source', fr: 'Source', de: 'Quelle', es: 'Fuente' },
  turnOn: { en: 'Turn on', fr: 'Allumer', de: 'Einschalten', es: 'Encender' },
  turnOff: { en: 'Turn off', fr: 'Éteindre', de: 'Ausschalten', es: 'Apagar' },
  down: { en: 'Volume −', fr: 'Volume −', de: 'Leiser', es: 'Volumen −' },
  up: { en: 'Volume +', fr: 'Volume +', de: 'Lauter', es: 'Volumen +' },
  mute: { en: 'Mute', fr: 'Sourdine', de: 'Stumm', es: 'Silencio' },
  missing: {
    en: 'Receiver not found',
    fr: 'Ampli introuvable',
    de: 'Receiver fehlt',
    es: 'Receptor no encontrado',
  },
});

/** Toasts of the widget buttons and results of the scene actions. */
export const TOAST = Object.freeze({
  sent: {
    en: (what) => `Sent: ${what}.`,
    fr: (what) => `Envoyé : ${what}.`,
    de: (what) => `Gesendet: ${what}.`,
    es: (what) => `Enviado: ${what}.`,
  },
});

/** Names of the remote keys (toasts, logs of the scene actions). */
export const KEY_NAMES = Object.freeze({
  power_on: { en: 'power on', fr: 'allumage', de: 'Einschalten', es: 'encendido' },
  power_off: { en: 'power off', fr: 'extinction', de: 'Ausschalten', es: 'apagado' },
  volume_up: { en: 'volume +', fr: 'volume +', de: 'lauter', es: 'volumen +' },
  volume_down: { en: 'volume −', fr: 'volume −', de: 'leiser', es: 'volumen −' },
  mute_toggle: { en: 'mute', fr: 'sourdine', de: 'stumm', es: 'silencio' },
  sleep: { en: 'sleep', fr: 'mise en sommeil', de: 'Sleep', es: 'temporizador' },
  play: { en: 'play', fr: 'lecture', de: 'Wiedergabe', es: 'reproducir' },
  pause: { en: 'pause', fr: 'pause', de: 'Pause', es: 'pausa' },
  previous: { en: 'previous', fr: 'précédent', de: 'zurück', es: 'anterior' },
  next: { en: 'next', fr: 'suivant', de: 'weiter', es: 'siguiente' },
  reverse: { en: 'rewind', fr: 'retour rapide', de: 'Rücklauf', es: 'retroceso' },
  forward: { en: 'fast forward', fr: 'avance rapide', de: 'Vorlauf', es: 'avance rápido' },
  up: { en: 'up', fr: 'haut', de: 'hoch', es: 'arriba' },
  down: { en: 'down', fr: 'bas', de: 'runter', es: 'abajo' },
  left: { en: 'left', fr: 'gauche', de: 'links', es: 'izquierda' },
  right: { en: 'right', fr: 'droite', de: 'rechts', es: 'derecha' },
  ok: { en: 'OK', fr: 'OK', de: 'OK', es: 'OK' },
  back: { en: 'back', fr: 'retour', de: 'zurück (Menü)', es: 'volver' },
  home: { en: 'home', fr: 'accueil', de: 'Home', es: 'inicio' },
  info: { en: 'info', fr: 'info', de: 'Info', es: 'info' },
  options: { en: 'options', fr: 'options', de: 'Optionen', es: 'opciones' },
});
