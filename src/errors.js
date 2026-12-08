// An AvrError (or anything) -> an ActionFailure in the four languages, shown
// in red by Gladys.

import { AvrError } from './hk/client.js';
import { ActionFailure, ERRORS, localized } from './i18n.js';

export function failureOf(err) {
  if (err instanceof ActionFailure) {
    return err;
  }
  const entry = err instanceof AvrError ? ERRORS[err.code] : undefined;
  return new ActionFailure(localized(entry ?? ERRORS.unreachable));
}
