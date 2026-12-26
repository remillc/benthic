// @ts-check
// Tips (task 2026-12-26-680, to-do #401): a bubble that points to a feature the diver cannot guess, once, when it is
// useful. Pure rules over a key-value store (lib/device-store.js in the app, a Map in tests/app/tips.test.mjs); the
// screen state is in lib/tips.svelte.js and the bubble in components/TipBubble.svelte.
//
// The rules:
//  - never in the first session of the app on this device (« jamais au premier lancement »);
//  - a tip shows from the second visit of its screen, only while its feature was never used;
//  - one tip per session at most, so never two in a row and never two on one screen;
//  - closed (X or a touch anywhere else) or its feature used: it never comes back, unless « Revoir les astuces »;
//  - the switch « Astuces » (Réglages › Affichage › Aide) turns them all off.
// Everything stays on this device (keys bc.tips*): it does not follow the account.

/** The tips, in the order of their screens. `screen`: the screen whose visits are counted. */
export const TIPS = Object.freeze({
  multiSelect: { screen: 'logbook' },
  kit: { screen: 'diveEquipment' },
  reminder: { screen: 'piece' },
  profileValues: { screen: 'dive' },
  greyFields: { screen: 'diveInfo' },
});

/** @typedef {keyof typeof TIPS} TipId */

export const KEYS = Object.freeze({
  enabled: 'bc.tipsEnabled',
  seen: 'bc.tipsSeen',
  visits: 'bc.tipsVisits',
  started: 'bc.tipsStarted',
});

/** @typedef {{ getItem(key: string): string|null, setItem(key: string, value: string): void, removeItem(key: string): void }} Store */

/** @param {string|null} text @param {any} fallback */
function json(text, fallback) {
  try {
    const v = text ? JSON.parse(text) : fallback;
    return v && typeof v === 'object' ? v : fallback;
  } catch {
    return fallback;
  }
}

/**
 * The tips of one app session over a store.
 * @param {Store} store
 */
export function createTips(store) {
  // The first session: the device had never started the app with tips. Marked at once, so the next session is the second.
  const firstSession = store.getItem(KEYS.started) !== '1';
  if (firstSession) store.setItem(KEYS.started, '1');
  /** The screens counted in this session, so that a screen mounted twice in a session counts once. @type {Set<string>} */
  const counted = new Set();
  let shownThisSession = false;

  /** @returns {Record<string, true>} */
  const seen = () => json(store.getItem(KEYS.seen), {});
  /** @returns {Record<string, number>} */
  const visits = () => json(store.getItem(KEYS.visits), {});

  return {
    firstSession,
    /** The switch « Astuces »: on by default. */
    enabled() {
      return store.getItem(KEYS.enabled) !== '0';
    },
    /** @param {boolean} on */
    setEnabled(on) {
      if (on) store.removeItem(KEYS.enabled);
      else store.setItem(KEYS.enabled, '0');
    },
    /** @param {TipId} id */
    isSeen(id) {
      return !!seen()[id];
    },
    /**
     * A visit of a screen: counted once per session (the logbook's list stays mounted; its second visit is the next
     * session). @param {string} screen @returns {number} the visits so far, this one included
     */
    visit(screen) {
      const all = visits();
      if (!counted.has(screen)) {
        counted.add(screen);
        all[screen] = (all[screen] ?? 0) + 1;
        store.setItem(KEYS.visits, JSON.stringify(all));
      }
      return all[screen] ?? 0;
    },
    /** Whether a tip may show now (its screen already visited). @param {TipId} id @param {boolean} [ready] false: its feature is not there */
    canShow(id, ready = true) {
      if (!ready || firstSession || shownThisSession || !this.enabled() || this.isSeen(id)) return false;
      return (visits()[TIPS[id].screen] ?? 0) >= 2;
    },
    /** The tip is on screen: no other one this session. */
    shown() {
      shownThisSession = true;
    },
    /** Closed, or its feature used: it never comes back. @param {TipId} id */
    markSeen(id) {
      const all = seen();
      if (all[id]) return;
      all[id] = true;
      store.setItem(KEYS.seen, JSON.stringify(all));
    },
    /** « Revoir les astuces »: every tip can show again, from the next visit of its screen. */
    reset() {
      store.removeItem(KEYS.seen);
      shownThisSession = false;
      counted.clear();
    },
  };
}
