// @ts-check
// The pure rules behind the account sync screens (inbox task 2026-11-23-338, docs/account-sync.md, « Screens »):
// the recovery key as the diver reads and types it, the time left on a pairing code, and the answers of the
// join summary. No engine, no key module: the components get these values as props.

const NBSP = ' ';

/** The base32 alphabet of the recovery key (RFC 4648: A to Z, 2 to 7). */
export const RECOVERY_KEY_ALPHABET = /^[A-Z2-7]+$/;
/** 128 random bits as base32: 26 characters (the last one holds 3 bits). */
export const RECOVERY_KEY_LENGTH = 26;
/** A pairing code lives 10 minutes. */
export const PAIRING_LIFETIME_MS = 10 * 60 * 1000;

/**
 * What the diver typed or pasted, as the 26 characters the key module reads: spaces, dashes and other separators
 * removed, upper case. The letters I, L, O, U and the digits 0, 1, 8, 9 are not base32 and are kept as typed, so
 * `recoveryKeyProblem` can refuse them.
 * @param {string} text
 */
export function normalizeRecoveryKey(text) {
  return String(text).replace(/[\s\-_. ‐-―]/g, '').toUpperCase();
}

/**
 * The key in groups of four, separated by a space: `ABCD EFGH IJKL MNOP QRST UV`. A group is never split by a line break
 * (the groups are drawn as separate words by the screen).
 * @param {string} text
 * @returns {string[]} the groups
 */
export function recoveryKeyGroups(text) {
  const key = normalizeRecoveryKey(text);
  /** @type {string[]} */
  const groups = [];
  for (let i = 0; i < key.length; i += 4) groups.push(key.slice(i, i + 4));
  return groups;
}

/** @param {string} text the key as one text, for the clipboard: groups of four separated by spaces */
export const recoveryKeyText = (text) => recoveryKeyGroups(text).join(' ');

/**
 * Why the key cannot be tried yet, or '' when it can.
 * @param {string} text
 * @returns {''|'empty'|'length'|'characters'}
 */
export function recoveryKeyProblem(text) {
  const key = normalizeRecoveryKey(text);
  if (!key) return 'empty';
  if (!RECOVERY_KEY_ALPHABET.test(key)) return 'characters';
  if (key.length !== RECOVERY_KEY_LENGTH) return 'length';
  return '';
}

/**
 * The time left on a pairing code, « 9 min 42 s » (« 42 s » under a minute), with non-breaking spaces. Rounded up to
 * the second, so the code never shows « 0 s » while it still works.
 * @param {number} remainingMs
 */
export function remainingText(remainingMs) {
  const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const min = Math.floor(seconds / 60);
  const s = seconds % 60;
  return min > 0 ? `${min}${NBSP}min${NBSP}${s}${NBSP}s` : `${s}${NBSP}s`;
}

/**
 * @param {number} expiresAt ms since 1970
 * @param {number} now ms since 1970
 */
export const remainingMs = (expiresAt, now) => Math.max(0, expiresAt - now);

/**
 * @typedef {object} AmbiguousMatch
 * @property {string} id the matcher's id of the pair (stable, used in the answer)
 * @property {string} thisDevice what this device has (« Détendeur Apeks MTX-R »)
 * @property {string} account what the account has
 */

/** @typedef {'same'|'two'} MatchChoice */

/**
 * The answers sent to `account-join.js`: one entry per ambiguous match, `same` true to merge the two pieces.
 * A match with no answer yet takes `fallback`.
 * @param {AmbiguousMatch[]} matches
 * @param {Record<string, MatchChoice|undefined>} choices
 * @param {MatchChoice} [fallback]
 * @returns {{ id: string, same: boolean }[]}
 */
export function joinResolutions(matches, choices, fallback = 'same') {
  return matches.map((m) => ({ id: m.id, same: (choices[m.id] ?? fallback) === 'same' }));
}

/**
 * The three counters of the join summary.
 * @param {{ recognised: number, added: number, matches: AmbiguousMatch[] }} summary
 * @returns {{ id: 'recognised'|'added'|'toConfirm', value: number }[]}
 */
export function joinCounters({ recognised, added, matches }) {
  return [
    { id: 'recognised', value: recognised },
    { id: 'added', value: added },
    { id: 'toConfirm', value: matches.length },
  ];
}

/**
 * Which screen of the account sync is due now, one at a time and in this order: another account, the missing key (the
 * pairing), the join, the recovery key. While the account key is missing the join is never offered: it comes after the key is
 * held (the join seals and merges with it). `due` says which questions were not asked yet in this run.
 * `orphaned` (items sealed under a key nobody holds any more) comes before the recovery key offer.
 * @param {{ status: string, differentAccount: boolean, keyMissing: boolean, joinNeeded: boolean, pullOnly: boolean, orphaned?: string[] }} state
 * @param {{ different: boolean, unlock: boolean, join: boolean, recovery: boolean, orphans?: boolean }} due
 * @returns {'different'|'unlock'|'join'|'orphans'|'recovery'|''}
 */
export function dueScreen(state, due) {
  if (state.differentAccount) return due.different ? 'different' : '';
  if (state.keyMissing) return due.unlock && state.status !== 'error' ? 'unlock' : '';
  if (state.joinNeeded) return due.join ? 'join' : '';
  if (state.status === 'synced' && !state.pullOnly && state.orphaned?.length && due.orphans) return 'orphans';
  if (state.status === 'synced' && !state.pullOnly && due.recovery) return 'recovery';
  return '';
}

/**
 * « Jumeler cet appareil » opens by itself once per device and account (Christian's decision of 1 December 2026): the device
 * store keeps, under JOIN_ASKED_KEY, the e-mails of the accounts it was shown for. After that only the account sheet's sync
 * line (« En attente : jumeler cet appareil ») opens it.
 */
export const JOIN_ASKED_KEY = 'bc.joinAsked';

/** Whether the join was already shown for this account on this device. @param {string|null|undefined} raw @param {string} email */
export function joinAskedFor(raw, email) {
  const id = email.trim().toLowerCase();
  if (!raw || !id) return false;
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) && list.includes(id);
  } catch {
    return false;
  }
}

/** The stored list with this account added. @param {string|null|undefined} raw @param {string} email */
export function withJoinAsked(raw, email) {
  const id = email.trim().toLowerCase();
  /** @type {string[]} */
  let list = [];
  try {
    const parsed = JSON.parse(raw ?? '[]');
    if (Array.isArray(parsed)) list = parsed.filter((x) => typeof x === 'string');
  } catch {
    // An unreadable value starts again.
  }
  return JSON.stringify(id && !list.includes(id) ? [...list, id] : list);
}

/** The 6-digit verification code as the diver compares it: `042 913` (a non-breaking space in the middle). @param {string} code */
export const groupedCode = (code) => (code.length === 6 ? `${code.slice(0, 3)}${NBSP}${code.slice(3)}` : code);

/** « A, B ou C »: the names of the paired devices as one text, in the interface language. @param {string[]} names @param {string} [language] */
export function namesText(names, language = 'fr') {
  try {
    return new Intl.ListFormat(language, { style: 'long', type: 'disjunction' }).format(names);
  } catch {
    return names.join(', ');
  }
}

/**
 * When a paired device was last seen, as the key of the text and its count: `today`, `yesterday` or `days` (calendar days).
 * @param {number} lastSeenAt ms since 1970 @param {number} [now]
 * @returns {{ key: 'seenToday'|'seenYesterday'|'seenDays', n: number }}
 */
export function seenParts(lastSeenAt, now = Date.now()) {
  const day = (/** @type {number} */ ms) => {
    const d = new Date(ms);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  const n = Math.max(0, Math.round((day(now) - day(lastSeenAt)) / 86400000));
  return n === 0 ? { key: 'seenToday', n } : n === 1 ? { key: 'seenYesterday', n } : { key: 'seenDays', n };
}

// ---------------------------------------------------------------------------------------------------------------
// The encrypted-data step of a new device (inbox task 2026-12-01-466, components/EncryptedDataStep.svelte)

/** The kinds a device names itself by (lib/device-name.js), in the order of `accountSync.device`. */
export const DEVICE_KINDS = /** @type {const} */ (['androidPhone', 'androidTablet', 'iphone', 'ipad', 'windows', 'mac', 'linux', 'unknown']);

/** @typedef {typeof DEVICE_KINDS[number]} NamedKind */

/**
 * The kind of another device, read back from the name it wrote (« Téléphone Android », « iPad »): the name is compared with
 * each catalog's `accountSync.device` texts (case and spaces aside). A name no catalog knows is `unknown`.
 * @param {string} name
 * @param {Record<string, string>[]} tables the `accountSync.device` objects of the loaded catalogs
 * @returns {NamedKind}
 */
export function deviceKindOf(name, tables) {
  const plain = (/** @type {unknown} */ s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const wanted = plain(name);
  if (!wanted) return 'unknown';
  for (const table of tables) {
    const kind = DEVICE_KINDS.find((k) => table && plain(table[k]) === wanted);
    if (kind) return kind;
  }
  return 'unknown';
}

/**
 * The account's other devices as the step names them: their kinds, the most recently seen first, each kind once. The first
 * one is the device the waiting page names (« Ouvrez Benthic sur votre iPad »); any of them can approve.
 * @param {{ name: string, lastSeenAt?: number }[]} devices
 * @param {Record<string, string>[]} tables
 * @returns {NamedKind[]}
 */
export function otherDeviceKinds(devices, tables) {
  const sorted = [...devices].sort((a, b) => (b.lastSeenAt ?? 0) - (a.lastSeenAt ?? 0));
  /** @type {NamedKind[]} */
  const kinds = [];
  for (const d of sorted) {
    const kind = deviceKindOf(d.name, tables);
    if (!kinds.includes(kind)) kinds.push(kind);
  }
  return kinds;
}

/**
 * What this device is called in the step's sentences (« cet iPhone », « cette tablette », « cet ordinateur »).
 * @param {{ phone: boolean, ios?: boolean, desktop?: boolean }} where
 * @returns {'phone'|'tablet'|'iphone'|'ipad'|'computer'}
 */
export function ownDeviceClass({ phone, ios = false, desktop = false }) {
  if (desktop) return 'computer';
  if (ios) return phone ? 'iphone' : 'ipad';
  return phone ? 'phone' : 'tablet';
}

/** The whole minutes left on a request, rounded up (« expire dans 9 min »); 0 once it expired. @param {number} remainingMs */
export const minutesLeft = (remainingMs) => (remainingMs > 0 ? Math.ceil(remainingMs / 60000) : 0);

/** The 6-digit code as the two groups of three tiles. @param {string} code @returns {[string[], string[]]} */
export const codeTiles = (code) => [code.slice(0, 3).split(''), code.slice(3, 6).split('')];
