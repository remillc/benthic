// @ts-check
// The screens of the account data sync, wired (inbox task 2026-11-23-338, docs/account-sync.md, « Screens »): which screen is
// open (`accountFlow`, read by components/AccountSyncHost.svelte) and what each button does with the engine
// (lib/account-sync.svelte.js) and the key functions (lib/account-keys.js, lib/secret-box.js). Benthic+ only.
//
// The pairing files, the recovery key and the account key reach the server as commits on the `benthic` branch
// (`commitAccountKeyFiles`); the keys themselves are held by the box (`adoptAccountKey`), and made the device's own only after the
// local sealed items are sealed again (`persistAccountKey`), so that a crash in between loses nothing.
import { pushLive, onPushLive } from './push-state.js';
import { t } from './i18n.js';
import { showSnackbar } from './snackbar.js';
import { deviceStore } from './device-store.js';
import { accountDataDeps, loadProfile } from './profile.svelte.js';
import { recoverAccountKey, startOver } from './account-keys.js';
import { renewRecoveryKey } from './recovery-key-renew.js';
import { isKeyPath } from './account-sync.js';
import { adoptAndReseal as adopt, approveRequest, cancelRequest, checkAnswer, clearAnswer, declineRequest, dropOwnDeviceRecord, finishPairing, ownDeviceId, pairedDevices, pendingRequests, requestAccess, touchDeviceRecord } from './account-pairing.js';
import { notifyAccessRequest } from './access-request-notify.js';
import { ensurePushRegistered, pushClient, removePushToken, wirePush } from './push-notifications.svelte.js';
import { currentDeviceKind, platformOf } from './device-name.js';
import { showTwoDeviceNotice } from './two-device-notice.js';
import { accountLock } from './locked-data.svelte.js';
import { benthicPlusAccount } from './benthic-plus-state.svelte.js';
import { JOIN_ASKED_KEY, joinAskedFor, withJoinAsked } from './account-sync-screens.js';
import {
  accountSync,
  analyseJoin,
  applyJoin,
  commitAccountKeyFiles,
  commitPairingFiles,
  eraseAccountOrphans,
  dismissAccountConflicts,
  forgetLastAccount,
  listAccountPaths,
  fetchAccountKeys,
  keyFileOnServer,
  readAccountKeys,
  syncAccountNow,
  takeAccountData,
} from './account-sync.svelte.js';

/** @typedef {'requestEnded'|'approve'|'mismatch'|'paired'|'joined'|'offer'|'show'|'startOver'|'join'|'different'|'orphans'|'renew'} AccountScreen */

/**
 * The full-screen encrypted-data step of a device without the account key (inbox task 2026-12-01-466,
 * components/EncryptedDataStep.svelte): 'welcome' (the two ways), 'waiting' (the request and its code), 'done' (the key arrived),
 * 'lost' (no device and no recovery key), 'key' (the recovery key, task 2026-12-01-467). The dialogs of `screen` open over it.
 * @typedef {''|'welcome'|'waiting'|'done'|'lost'|'key'} EncryptedPage
 */

/** The screen open now ('' when none) and what it shows. */
export const accountFlow = $state({
  /** @type {''|AccountScreen} */
  screen: '',
  /** @type {EncryptedPage} */
  page: '',
  /** The 6-digit code of the request in view (the new device's own, or the one the paired device is asked to approve). */
  code: '',
  /** When the new device's request expires, ms since 1970. */
  expiresAt: 0,
  /** The request the paired device is asked about. */
  requestId: '',
  /** The requests of new devices waiting for an answer, as the paired device read them. @type {{ id: string, deviceName: string, code: string, expiresAt: number }[]} */
  requests: [],
  /** Why the new device's request ended: 'declined', 'expired' or 'failed'. */
  endReason: '',
  /** The paired device that refused (empty when unknown). */
  endBy: '',
  /** The paired devices of the account, named by the encrypted-data step (« Sur votre iPad … »). @type {{ id: string, name: string, lastSeenAt: number }[]} */
  devices: [],
  /** The key arrived (pairing, recovery key or start-over) while a first-launch step waits for it. */
  unlocked: false,
  busy: false,
  /** '' or 'wrong' (the recovery key was refused). */
  error: '',
  /** The recovery key just made, shown once. */
  recoveryKey: '',
  /** The device asking for access (the paired device's question). */
  deviceName: '',
  /** @type {{ recognised: number, added: number, matches: import('./account-sync-screens.js').AmbiguousMatch[] }} */
  join: { recognised: 0, added: 0, matches: [] },
  /** The two lines of the confirmation after the join. @type {string[]} */
  joinedLines: [],
});

/**
 * Asked once per run of the app; a later manual sync or a button asks again. The join is also remembered on the device, per
 * account (JOIN_ASKED_KEY): it opens by itself only once, then the account sheet's sync line opens it (joinWaiting).
 */
const asked = { join: false, different: false, orphans: false };
/** The recovery key's « Plus tard »: asked again after a week. */
const RECOVERY_LATER_KEY = 'bc.accountRecoveryLater';
const RECOVERY_PAUSE_MS = 7 * 24 * 60 * 60 * 1000;
/** How often a screen that waits for the other device looks at the server. */
const WATCH_MS = 3000;

/** @type {ReturnType<typeof setInterval>|null} */
let watcher = null;
/** The request this device made and waits on. @type {import('./account-pairing.js').AccessRequest|null} */
let pairing = null;

const stopWatching = () => {
  if (watcher !== null) clearInterval(watcher);
  watcher = null;
};

/** @param {string} key */
const say = (key) => showSnackbar(t(key));

/** @returns {Promise<{ key: string, kid: string }|null>} the account key this device holds, or null */
async function heldAccountKey() {
  const { box } = accountDataDeps();
  const kid = box.getAccountKid();
  const key = await box.accountKeyBase64();
  return kid && key ? { key, kid } : null;
}

export function closeScreen() {
  stopWatching();
  pairing = null;
  accountFlow.screen = '';
  accountFlow.busy = false;
  accountFlow.error = '';
  accountFlow.recoveryKey = '';
  accountFlow.code = '';
  accountFlow.requestId = '';
  accountFlow.endReason = '';
  accountFlow.endBy = '';
}

/** The encrypted-data step goes to one of its pages; a dialog over it closes. @param {EncryptedPage} page */
const openPage = (page) => {
  stopWatching();
  accountFlow.busy = false;
  accountFlow.error = '';
  accountFlow.screen = '';
  accountFlow.page = page;
};

/** The encrypted-data step closes (« Plus tard » confirmed, « Continuer », the start-over done), with any dialog over it. */
export function closeEncryptedStep() {
  closeScreen();
  accountFlow.page = '';
}

/** @param {AccountScreen} screen */
const open = (screen) => {
  stopWatching();
  accountFlow.busy = false;
  accountFlow.error = '';
  accountFlow.screen = screen;
};

// ---------------------------------------------------------------------------------------------------------------
// The account key arrives on this device (pairing or recovery key)

/**
 * This device now holds the account key: the local sealed files are sealed again with it (they go up at the next run), then it
 * becomes the device's own key.
 * @param {{ key: string, kid: string }} account
 */
async function adoptAndReseal(account) {
  await adopt(account, accountDataDeps());
  accountSync.keyMissing = false;
  accountSync.locked = [];
}

/**
 * After the key arrived: « Vos informations chiffrées sont arrivées » at once (the step's last page; a recovery key entered from the
 * locked card, without the step, shows the short confirmation dialog) (the key is held, whatever the server does next), then the sealed items
 * are sent sealed with it and read again in the background. When the sync finds data on both sides the join follows once the
 * confirmation is closed (components/AccountSyncHost.svelte).
 */
async function afterUnlocked() {
  accountFlow.unlocked = true;
  if (accountFlow.page) openPage('done');
  else open('paired');
  try {
    await syncAccountNow();
    await loadProfile();
  } catch (e) {
    console.error('Syncing after the key arrived', e);
  }
}

/** @param {unknown} e */
const codeOf = (e) => String(/** @type {any} */ (e)?.message ?? e);

// ---------------------------------------------------------------------------------------------------------------
// A paired device approves the requests of new devices (to-do #183)

/** What a pairing step needs of the engine: the server's key files, and a commit of key files only (no data is touched). */
const pairingDeps = () => ({ fetchKeys: fetchAccountKeys, commitKeyFiles: commitPairingFiles });

/** Requests the diver closed with Back or « Plus tard »: not shown again by themselves in this run of the app. @type {Set<string>} */
const dismissed = new Set();

/** How often a paired device looks for requests while the app is open and in front. */
export const REQUEST_POLL_MS = 15000;

wirePush({
  deviceId: async () => ownDeviceId({ store: accountDataDeps().store }),
  open: (id) => void wantRequest(id),
  arrived: () => void refreshRequests({ network: true }),
});

/** This device's name as the other devices read it. */
const ownName = () => t(`accountSync.device.${currentDeviceKind()}`);

/** Keeps the requests the paired device knows of; a dialog about a request that is gone (answered on another device, expired) closes. @param {typeof accountFlow.requests} list */
function setRequests(list) {
  accountFlow.requests = list;
  if (accountFlow.screen === 'approve' && accountFlow.requestId && !list.some((r) => r.id === accountFlow.requestId) && !accountFlow.busy) closeScreen();
}

/** The requests already known: a new one found while the app is not in front is notified. @type {Set<string>} */
const known = new Set();

/**
 * Looks for requests: on the server (`network`) or in the working copy the last run left (no network). Never throws.
 * @param {{ network: boolean }} how
 * @returns {Promise<boolean>} false when the look failed (the list is then left as it was)
 */
export async function refreshRequests({ network }) {
  try {
    const keys = network ? await fetchAccountKeys() : await readAccountKeys();
    const list = await pendingRequests(keys);
    const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    for (const r of list) {
      // A device that has a push token is told by the system itself, even when closed: no second notification.
      if (!known.has(r.id) && hidden && !pushClient.registered()) void notifyAccessRequest(r);
      known.add(r.id);
    }
    setRequests(list);
    return true;
  } catch (e) {
    if (codeOf(e) !== 'UNREACHABLE' && codeOf(e) !== 'NO_WORKING_COPY') console.warn('Looking for access requests', e);
    return false;
  }
}

/**
 * Starts looking: now, every `REQUEST_POLL_MS` (in front or not: a notification is shown when it is not), when the app comes back
 * to the front, and after each sync run (`afterRun`, without the network). Returns the function that stops it.
 * @returns {() => void}
 */
export function watchRequests() {
  const look = () => void refreshRequests({ network: true });
  look();
  // While the push channel is live the server says when a request comes (a `changed` on the account branch looks at once,
  // lib/push-sync.svelte.js): the 15 s polling rests, and is back as soon as the channel drops (with one look at once).
  const timer = setInterval(() => {
    if (!pushLive()) look();
  }, REQUEST_POLL_MS);
  const offLive = onPushLive((live) => {
    if (!live) look();
  });
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', look);
  return () => {
    clearInterval(timer);
    offLive();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', look);
    setRequests([]);
  };
}

/** A paired device writes its name and when it was last seen on the branch (at most every 6 hours), for the new device's list. Never throws. */
export async function touchDevice() {
  try {
    const { store, box } = accountDataDeps();
    await touchDeviceRecord({ store, box, name: ownName(), platform: platformOf(currentDeviceKind()), commitKeyFiles: commitPairingFiles, fetchKeys: fetchAccountKeys });
    // The record has its id: this device's push token can be sent under it (never waited for, never fatal).
    void ensurePushRegistered();
  } catch (e) {
    console.warn('Writing this device’s record', e);
  }
}

/** A device that does not hold the account key removes the record an earlier run wrote for it. Never throws. */
export async function dropDeviceRecord() {
  // Without the key a push is of no use: the token leaves the server too.
  removePushToken();
  try {
    const { store } = accountDataDeps();
    await dropOwnDeviceRecord({ store, commitKeyFiles: commitPairingFiles, fetchKeys: fetchAccountKeys });
  } catch (e) {
    if (codeOf(e) !== 'UNREACHABLE') console.warn('Removing this device’s record', e);
  }
}

/** The paired devices the account lists, without this one. @param {{ devices?: { path: string, json: any }[] }} keys */
async function listDevices(keys) {
  const { store } = accountDataDeps();
  return pairedDevices(keys, { exceptId: await ownDeviceId({ store }) });
}

/** Reads the paired devices from the server (no data) for the new device's dialogs. Never throws. */
export async function refreshDevices() {
  try {
    accountFlow.devices = await listDevices(await fetchAccountKeys());
  } catch (e) {
    if (codeOf(e) !== 'UNREACHABLE') console.warn('Listing the paired devices', e);
  }
}

/** The request a touched notification names: shown as soon as it is known, even if the diver put it aside before. */
let wanted = '';

/**
 * A system notification of an access request was touched (inbox task 2026-11-23-356, part 3): the request is looked for at once
 * and put in front of the diver (the approval dialog) as soon as this device can answer it; a request that is already answered
 * or expired says so.
 * @param {string} id
 */
export async function wantRequest(id) {
  wanted = id;
  dismissed.delete(id);
  const looked = await refreshRequests({ network: true });
  if (looked && wanted === id && !accountFlow.requests.some((r) => r.id === id)) {
    wanted = '';
    say('accountSync.pair.requestGone');
  }
}

/** The request to show now: the one a notification named, else the newest one the diver has not put aside. */
export const requestDue = () => (wanted ? accountFlow.requests.find((r) => r.id === wanted) : null) ?? accountFlow.requests.find((r) => !dismissed.has(r.id)) ?? null;

/** @param {{ id: string, deviceName: string, code: string }} request */
export function askApproval(request) {
  if (wanted === request.id) wanted = '';
  accountFlow.requestId = request.id;
  accountFlow.deviceName = request.deviceName;
  accountFlow.code = request.code;
  open('approve');
}

/** « Plus tard » (Back, the scrim): the request stays on the server until it expires; it is not asked again by itself. */
export function putAsideRequest() {
  if (accountFlow.requestId) dismissed.add(accountFlow.requestId);
  closeScreen();
}

/** @param {string} id */
const forget = (id) => setRequests(accountFlow.requests.filter((r) => r.id !== id));

/** « Autoriser »: only now is the key wrapped and anything committed. */
export async function approveNow() {
  const account = await heldAccountKey();
  const id = accountFlow.requestId;
  if (!account || !id) return closeScreen();
  accountFlow.busy = true;
  try {
    const name = accountFlow.deviceName;
    await approveRequest(id, account, pairingDeps());
    forget(id);
    closeScreen();
    showSnackbar(t('accountSync.pair.approved', { name }));
  } catch (e) {
    console.error('Approving the access request', e);
    forget(id);
    closeScreen();
    say(codeOf(e) === 'PAIRING_EXPIRED' ? 'accountSync.pair.requestGone' : 'accountSync.pair.failed');
  }
}

/**
 * « Refuser »: the request is deleted and a marker with this device's name tells the new device who refused (nothing else is
 * written). « Les codes sont différents » does the same, then says what it means (`mismatch`).
 * @param {boolean} [mismatch]
 */
export async function declineNow(mismatch = false) {
  const id = accountFlow.requestId;
  if (!id) return closeScreen();
  accountFlow.busy = true;
  try {
    await declineRequest(id, ownName(), pairingDeps());
  } catch (e) {
    console.error('Declining the access request', e);
    say('accountSync.pair.failed');
  }
  forget(id);
  if (mismatch) open('mismatch');
  else closeScreen();
}

export const declineMismatch = () => declineNow(true);

// ---------------------------------------------------------------------------------------------------------------
// This device has no key (items 1 to 4)

/**
 * « Demander l’accès »: the request is sent (no camera, the same on a phone, a tablet and a computer), the 6 digits are shown, and
 * the answer is awaited. Nothing but key files is committed; the diver's data is not touched before the key is held.
 */
export async function askForAccess() {
  openPage('waiting');
  accountFlow.busy = true;
  accountFlow.code = '';
  try {
    const request = await requestAccess({ deviceName: ownName(), platform: platformOf(currentDeviceKind()) }, pairingDeps());
    pairing = request;
    accountFlow.devices = request.devices ?? [];
    accountFlow.code = request.code;
    accountFlow.expiresAt = request.expiresAt;
    accountFlow.busy = false;
    watcher = setInterval(() => void lookForAnswer(), WATCH_MS);
  } catch (e) {
    console.error('Asking for access', e);
    pairing = null;
    openPage('welcome');
    say(codeOf(e) === 'UNREACHABLE' ? 'accountSync.pair.offline' : 'accountSync.pair.failed');
  }
}

/** @type {boolean} */
let looking = false;

/** One look at the server while the request waits. */
async function lookForAnswer() {
  const mine = pairing;
  if (!mine || accountFlow.page !== 'waiting' || looking) return;
  looking = true;
  try {
    const answer = await checkAnswer(mine, pairingDeps());
    if (pairing !== mine || accountFlow.page !== 'waiting') return;
    if (answer.state === 'waiting') return;
    stopWatching();
    if (answer.state === 'answer') {
      accountFlow.busy = true;
      const { store, box } = accountDataDeps();
      await finishPairing(mine, answer.json, { store, box, ...pairingDeps() });
      accountSync.keyMissing = false;
      accountSync.locked = [];
      await afterUnlocked();
    } else {
      pairing = null;
      const by = answer.state === 'declined' ? answer.by : '';
      if (answer.state === 'declined') void clearAnswer(mine, pairingDeps());
      // Back on the step's first page, the dialog saying why over it.
      accountFlow.page = 'welcome';
      open('requestEnded');
      accountFlow.endReason = answer.state;
      accountFlow.endBy = by;
    }
  } catch (e) {
    // A server that does not answer for a moment is not the end of the request: it is looked at again, until it expires.
    if (codeOf(e) === 'UNREACHABLE') return;
    console.error('Waiting for the approval', e);
    stopWatching();
    pairing = null;
    accountFlow.busy = false;
    accountFlow.page = 'welcome';
    open('requestEnded');
    accountFlow.endReason = 'failed';
  } finally {
    looking = false;
  }
}

/** « Annuler » while waiting: the request is deleted (best effort: it expires anyway); the step's first page again. */
export function cancelAccessRequest() {
  const mine = pairing;
  pairing = null;
  openPage('welcome');
  accountFlow.code = '';
  if (mine) cancelRequest(mine, pairingDeps()).catch((e) => console.warn('Deleting the access request', e));
}

/** « Saisir ma clé de secours »: the step's key page (task 2026-12-01-467). */
export function openRecoveryKeyEntry() {
  openPage('key');
}

/** @param {string} input the 26 characters */
export async function enterRecoveryKey(input) {
  accountFlow.busy = true;
  accountFlow.error = '';
  try {
    const file = (await fetchAccountKeys()).recovery;
    if (!file) throw new Error('RECOVERY_KEY_WRONG');
    const account = await recoverAccountKey(input, file);
    await adoptAndReseal(account);
    await afterUnlocked();
  } catch (e) {
    const code = codeOf(e);
    accountFlow.busy = false;
    if (code === 'RECOVERY_KEY_WRONG' || code === 'RECOVERY_KEY_INVALID' || code === 'RECOVERY_FILE_INVALID') accountFlow.error = 'wrong';
    else {
      console.error('Using the recovery key', e);
      say('accountSync.key.failed');
    }
  }
}

/** « Repartir sans les données chiffrées »: a new account key; the sealed files go from the account and from this device. */
export async function startOverNow() {
  accountFlow.busy = true;
  try {
    const { store } = accountDataDeps();
    const plan = await startOver(await listAccountPaths());
    const { box } = accountDataDeps();
    await box.adoptAccountKey(plan.key.key);
    await box.persistAccountKey();
    /** @type {[string, unknown][]} */
    const writes = [];
    for (const path of plan.stripEnc) {
      const json = await store.read(path);
      if (json) {
        const { enc, ...rest } = json;
        writes.push([path, rest]);
      }
    }
    const removes = plan.deletes.filter((p) => !isKeyPath(p));
    if (writes.length || removes.length) await store.trackedBatch({ writes, removes });
    const result = await commitAccountKeyFiles({ writes: [plan.account], deletes: plan.deletes.filter(isKeyPath), message: 'Benthic: start over' });
    if (result.status !== 'synced') throw new Error(result.error ?? result.status);
    await loadProfile();
    accountSync.keyMissing = false;
    accountFlow.unlocked = true;
    closeEncryptedStep();
  } catch (e) {
    console.error('Starting over', e);
    accountFlow.busy = false;
    say('accountSync.startOver.failed');
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The recovery key (items 9 and 10)

/** Whether the offer is due: never made, and not postponed within the last week. */
export function recoveryOfferDue() {
  if (accountSync.hasRecovery) return false;
  const later = Number(deviceStore.getItem(RECOVERY_LATER_KEY) ?? 0);
  return !(later && Date.now() - later < RECOVERY_PAUSE_MS);
}

export function offerRecoveryKey() {
  open('offer');
}

export function postponeRecoveryKey() {
  deviceStore.setItem(RECOVERY_LATER_KEY, String(Date.now()));
  closeScreen();
}

/** The first-time offer's « Créer la clé »: the same path as a new key, so a key the server does not hold is never shown. */
export function makeRecoveryKey() {
  return makeNewRecoveryKey(false);
}

/** Whether this device holds the account key (the « Clé de secours » row of « Gérer le compte »). */
export async function holdsAccountKey() {
  return !!(await heldAccountKey());
}

/**
 * « Gérer le compte » → « Clé de secours » (task 2026-12-06-521): asks first when the account has a key (« Créer une nouvelle
 * clé de secours ? »), else makes the first one at once.
 * @param {boolean} replacing the account has a recovery key
 */
export function askNewRecoveryKey(replacing) {
  if (replacing) open('renew');
  else void makeNewRecoveryKey(false);
}

/**
 * Makes a recovery key and shows it once the server holds its file (lib/recovery-key-renew.js). A push that fails puts the
 * previous file back, shows nothing and says so.
 * @param {boolean} replacing an older key exists (the snackbar says it still works)
 */
export async function makeNewRecoveryKey(replacing) {
  const account = await heldAccountKey();
  if (!account) return closeScreen();
  accountFlow.busy = true;
  try {
    const made = await renewRecoveryKey({ account, fetchKeys: fetchAccountKeys, commitKeyFiles: commitPairingFiles, onServer: keyFileOnServer });
    accountSync.hasRecovery = true;
    accountFlow.recoveryKey = made.recoveryKey;
    open('show');
  } catch (e) {
    console.error('Making the recovery key', /** @type {any} */ (e)?.message ?? e);
    closeScreen();
    say(replacing ? 'accountSync.renew.failed' : 'accountSync.key.failed');
  }
}

/** « Copier »: the key in groups of four. @param {string} text */
export async function copyRecoveryKey(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (e) {
    console.error('Copying the recovery key', e);
  }
}

/** « Je l’ai notée »: the key is not kept anywhere on this device. */
export function doneWithRecoveryKey() {
  closeScreen();
}

// ---------------------------------------------------------------------------------------------------------------
// Joining (item 11), another account, the two-device notice (item 12)

/** @param {string} kind @param {Record<string, any>} item */
function itemLabel(kind, item) {
  const parts = {
    gear: [item.name || [item.brand, item.model].filter(Boolean).join(' ')],
    kit: [item.name],
    maintenance: [item.task],
    certification: [item.title || [item.agency, item.level].filter(Boolean).join(' ')],
  };
  return (/** @type {Record<string, string[]>} */ (parts)[kind] ?? [item.name]).filter(Boolean).join(' ') || t('accountSync.item');
}

/** What joining would do, then the summary. */
export async function openJoin() {
  asked.join = true;
  // The pairing comes first: the join seals and merges with the account key.
  if (accountSync.keyMissing) return;
  accountFlow.busy = true;
  const analysis = await analyseJoin();
  accountFlow.busy = false;
  // Another screen opened meanwhile (a button of the diver): the question is asked again after it.
  if (accountFlow.screen) {
    asked.join = false;
    return;
  }
  if (analysis.state === 'ready') {
    accountFlow.join = {
      recognised: analysis.recognised ?? 0,
      added: analysis.added ?? 0,
      matches: (analysis.ambiguous ?? []).map((m) => ({ id: m.key, thisDevice: itemLabel(m.kind, m.local), account: itemLabel(m.kind, m.remote) })),
    };
    open('join');
    deviceStore.setItem(JOIN_ASKED_KEY, withJoinAsked(deviceStore.getItem(JOIN_ASKED_KEY), benthicPlusAccount.email));
  } else if (analysis.state === 'nothing') {
    await forgetLastAccount();
  } else if (analysis.state !== 'DIFFERENT_ACCOUNT') {
    say('accountSync.join.failed');
  }
}

/** @param {{ id: string, same: boolean }[]} answers */
export async function confirmJoin(answers) {
  accountFlow.busy = true;
  const result = await applyJoin(answers.map((a) => ({ key: a.id, choice: a.same ? 'same' : 'two' })));
  if (result.state === 'joined') {
    await loadProfile();
    const confirmed = accountFlow.join.matches.length;
    const parts = [
      result.recognised ? t('accountSync.join.doneRecognised', { n: result.recognised }) : '',
      result.added ? t('accountSync.join.doneAdded', { n: result.added }) : '',
      confirmed ? t('accountSync.join.doneConfirmed', { n: confirmed }) : '',
    ].filter(Boolean);
    const lines = [parts.length ? t('accountSync.join.doneText', { parts: parts.join(', ') }) : t('accountSync.join.doneTextNone'), t('accountSync.join.doneSync')];
    // The confirmation replaces the summary; the recovery key offer, when due, follows it (the host asks again once it is closed).
    open('joined');
    accountFlow.joinedLines = lines;
  } else {
    accountFlow.busy = false;
    say('accountSync.join.failed');
  }
}

/**
 * « Ajouter ces données à … » (task 2026-12-06-520, the former « Utiliser ce compte »): this device's last sync is forgotten, the
 * join step (« Jumeler cet appareil ») decides what goes where; the changes not sent yet go to the signed-in account with it.
 */
export async function useThisAccount() {
  closeScreen();
  await forgetLastAccount();
}

/**
 * « Prendre les données de … » (task 2026-12-06-520): the device's copy of the account data is replaced by the signed-in
 * account's; the other account keeps its own on the server. Then « Données de … en place ». Offline or on a failure nothing is
 * changed here and the dialog stays, with a snackbar.
 */
export async function takeThisAccount() {
  const email = benthicPlusAccount.email ?? '';
  accountFlow.busy = true;
  try {
    await takeAccountData();
    closeScreen();
    showSnackbar(t('accountSync.different.taken', { email }));
  } catch (e) {
    console.error('Taking the account data', e);
    accountFlow.busy = false;
    say(codeOf(e) === 'UNREACHABLE' ? 'accountSync.different.offline' : 'accountSync.different.failed');
  }
}

export function askDifferentAccount() {
  asked.different = true;
  open('different');
}

/**
 * The choice is left pending (« Fermer », Back, the scrim): nothing is sent and nothing changes; the account sheets' sync line
 * says « Synchronisation en pause » with « Choisir » (`choiceWaiting`, `chooseAgain`).
 */
export function putAsideChoice() {
  closeScreen();
}

/** « Choisir » on the account sheets' sync line: the sheet closes and the dialog opens again. */
export function chooseAgain() {
  asked.different = true;
  open('different');
}

/** The name the notice shows for the file two devices changed. @param {string} path */
async function conflictName(path) {
  const { store } = accountDataDeps();
  if (path.startsWith('profile/')) return t('accountSync.itemProfile');
  if (path.startsWith('settings/')) return t('accountSync.itemSettings');
  const json = await store.read(path).catch(() => null);
  return String(json?.name ?? json?.task ?? json?.title ?? '') || t('accountSync.item');
}

/** The notice « modifié sur deux appareils » for the first of the files two devices changed, then the list is cleared. */
export async function announceConflicts() {
  const first = accountSync.conflicts[0];
  if (!first) return;
  const name = await conflictName(first.path);
  dismissAccountConflicts();
  showTwoDeviceNotice(name);
}

// ---------------------------------------------------------------------------------------------------------------
// The flags the profile screens and the account sheet read (lib/locked-data.svelte.js)

/** @param {{ locked: boolean }} flags */
export function setLockFlags({ locked }) {
  accountLock.locked = locked;
}

export function wireLockActions() {
  accountLock.onpair = () => askUnlock();
}


/** A new sync run began: the questions the diver closed (the join, another account) may be asked again by its result. */
/** Items sealed under a key nobody holds any more (docs/account-sync.md, « Orphaned items »): asked once per run of the app. */
export const orphansDue = () => !asked.orphans;

export function askOrphans() {
  asked.orphans = true;
  open('orphans');
}

/** « Effacer »: the unreadable items go from this device and from the account; the clear fields of the profile stay. */
export async function eraseOrphansNow() {
  accountFlow.busy = true;
  try {
    await eraseAccountOrphans();
    await loadProfile();
    closeScreen();
  } catch (e) {
    console.error('Erasing the items nobody can open', e);
    accountFlow.busy = false;
    say('accountSync.orphans.failed');
  }
}

export function resetQuestions() {
  asked.join = false;
  asked.different = false;
}

/**
 * Whether a modal that is not the account's own is open (the sync failure sheet, any dialog): a question the sync asks by itself
 * waits for it (components/AccountSyncHost.svelte looks again every second) instead of stacking over it or being lost.
 */
export function modalInTheWay() {
  if (typeof document === 'undefined') return false;
  return !!document.querySelector('.sheet-modal.modal-in, .popup.modal-in, .actions-modal.modal-in, .dialog.modal-in, .bc-md3-dialog');
}

export const joinDue = () => !asked.join && !joinAskedFor(deviceStore.getItem(JOIN_ASKED_KEY), benthicPlusAccount.email);

/**
 * The join waits for the diver (the dialog was closed): the account sheets' sync line says so and opens it again on a touch.
 * Not while the key is missing (the pairing comes first) nor while another account is asked about.
 */
export const joinWaiting = () => benthicPlusAccount.signedIn && accountSync.joinNeeded && !accountSync.keyMissing && !accountSync.differentAccount;
export const differentDue = () => !asked.different;

/** The choice of « Données d’un autre compte » waits for the diver: the account sheets' sync line says « Synchronisation en pause ». */
export const choiceWaiting = () => benthicPlusAccount.signedIn && accountSync.differentAccount;

/** The encrypted-data step, on its first page: only at the first launch and when the diver asks (the locked card, Compte), never by itself. */
export function askUnlock() {
  openPage('welcome');
  void refreshDevices();
}

/** « Je n’ai plus aucun de ces appareils »: what it means, then « Chercher encore » or « Effacer et repartir ». */
export function showNoDevice() {
  openPage('lost');
}

/** « Chercher encore »: the step's first page again. */
export function searchAgain() {
  openPage('welcome');
}

/** « Effacer et repartir »: the existing confirmation « Repartir sans les données chiffrées », over the step. */
export function openStartOver() {
  open('startOver');
}

/**
 * Sign-in on a device without the data key (task 2026-11-23-348): right after the logbook download, the account's keys are read
 * (the working copy of the `benthic` branch is cloned, nothing of the data is received or joined). Says whether this device must be
 * paired and which paired devices can approve. Never throws: a server that does not answer leaves the pairing to the usual question.
 * @returns {Promise<{ pairNeeded: boolean, devices: { id: string, name: string, lastSeenAt: number }[] }>}
 */
export async function probeSignInKeys() {
  accountFlow.unlocked = false;
  try {
    const keys = await fetchAccountKeys();
    if (keys.kid && keys.keyMissing) {
      accountFlow.devices = await listDevices(keys);
      return { pairNeeded: true, devices: accountFlow.devices };
    }
  } catch (e) {
    if (codeOf(e) !== 'UNREACHABLE') console.warn('Reading the account keys at sign-in', e);
  }
  return { pairNeeded: false, devices: [] };
}
