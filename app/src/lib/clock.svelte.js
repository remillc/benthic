// @ts-check
// One clock for the texts that say how long ago something happened (« Synchronisé il y a 2 min »): the components that
// show one read `now` from here instead of each keeping its own timer, and the text moves on while it is on screen. The
// relative time stays a text built by lib/format.js inside its translated sentence (one key per text); only its clock is
// shared.
import { localNowIso } from './format.js';

/** How often the clock moves: the shortest unit shown is the minute. */
const EVERY_MS = 30000;

let current = $state(localNowIso());
let readers = 0;
/** @type {ReturnType<typeof setInterval>|null} */
let timer = null;

/**
 * The local time (`localNowIso`), moving every 30 s while at least one component that called this is mounted. Call it
 * while a component starts.
 * @returns {{ readonly now: string }}
 */
export function useClock() {
  $effect(() => {
    if (readers++ === 0) {
      current = localNowIso();
      timer = setInterval(() => (current = localNowIso()), EVERY_MS);
    }
    return () => {
      if (--readers === 0 && timer) {
        clearInterval(timer);
        timer = null;
      }
    };
  });
  return {
    get now() {
      return current;
    },
  };
}
