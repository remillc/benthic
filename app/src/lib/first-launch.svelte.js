// @ts-check
// The state of the release edition's first launch (task 2026-11-15-218): the stack of steps shown,
// the logbook's name, what is being imported, the cloud service. The steps and their order are in
// first-launch-steps.js (pure); this file holds them as reactive state for the screens. The blue
// panel does not read it: it stays as it is on every step.
import { back, backToName, backToStep, enterDownload, enterOffer, enterSend, enterWelcome, forward, importRead, menuEntry, replaceTop } from './first-launch-steps.js';
import { newDownloadProgress } from './first-launch-import.js';
import { onLanguageChange, t } from './i18n.js';
import { afterServerLookup } from './server-create.js';

/** @typedef {import('./first-launch-steps.js').Step} Step */
/** @typedef {import('./import-summary.js').ImportSummary} ImportSummary */

/**
 * What the diver brings: a picked file, a file already staged in the
 * app's cache (`staged`: a file shared with the app; only its path), or the
 * divelogs.de logbook downloaded into the app's cache.
 * @typedef {{ kind: 'file', file: File, name: string, summary: ImportSummary, csv?: { params: import('benthic-core').CsvParams, companion: File|null } }
 *   | { kind: 'staged', path: string, fileName: string, name: string, summary: ImportSummary }
 *   | { kind: 'benthic', file: { name: string }, stagedPath?: string, inspection: import('./benthic-import.js').Inspection, name: string, summary: ImportSummary }
 *   | { kind: 'divelogs', path: string, paths?: string[], name: string, summary: ImportSummary }} ImportSource
 * A resumable divelogs.de download is several files (`paths`); `path` is the first one.
 */

/**
 * A logbook found in the cloud account (« Choisissez votre carnet »).
 * @typedef {{ id: string, name: string, dives: number, changed: string }} FoundLogbook
 */

export const flow = $state({
  /** @type {Step[]} */
  stack: /** @type {Step[]} */ (['start']),
  /** Where the first launch was entered from: `'menu'` is the logbook's menu (it can be left), '' the first start. */
  origin: /** @type {''|'menu'} */ (''),
  /** Entered from « Nouveau carnet » or « Importer un carnet… » of the logbook's menu: the end replaces the open logbook. */
  replace: false,
  /**
   * Entered from « Télécharger depuis divelogs.de » of the empty logbook (12 December 2026): the dives read go into the open
   * logbook, no « Nouveau carnet » step.
   */
  intoOpen: false,
  /** The file picked by « Importer un carnet… », read once the import step is on screen. @type {File|null} */
  menuFile: /** @type {File|null} */ (null),
  /** The desktop app's sign-in screen « Benthic sur ordinateur demande un compte Benthic+ » (task 2026-11-27-414): the Benthic+ connect step with its own texts. */
  desktopAccess: false,
  /** « S’abonner » of the free account sheet (10 December 2026): after the e-mail code, the store's purchase sheet instead of the offer. */
  subscribe: false,
  /** « Se reconnecter »: the server refused this device's access (lib/open-offer.svelte.js, reconnect). */
  reconnect: false,
  /** The account's logbook could not be read: « Pour commencer » does not say that the account has none. */
  lookupFailed: false,
  /** The screen to show again when the first launch is left from its first step: the account sheet that opened it. */
  returnTo: /** @type {''|'account'} */ (''),
  /**
   * Who opened the Benthic+ screens from « Gérer le compte » (task 2026-12-22-648): `subscriber`, a yearly subscriber's « Voir les
   * offres » (the offer in subscriber mode); `owner`, an owner's « Ce qui est inclus » (the list, with nothing to buy).
   */
  plusMode: /** @type {''|'subscriber'|'owner'} */ (''),
  /** « Découvrir Benthic+ » was opened from « Votre forfait » (desktop app): « Retour » and Escape show that sheet again. */
  fromPlanSheet: false,
  /** Set by « Retour » of « Découvrir Benthic+ » when it came from « Votre forfait »: the plan line opens the sheet when it is shown again. */
  reopenPlanSheet: false,
  /** The way the last move went, for the transition: the column slides the other way on « Retour ». */
  direction: /** @type {'forward'|'back'} */ ('forward'),
  /** The logbook's name (the field of « Nouveau carnet »). */
  name: t('welcomeSteps.defaultName'),
  /** Key of the cloud service chosen (CLOUD_SERVICES). */
  service: '',
  /** The connection to the cloud service chosen: not started, the browser page open, or refused (cloud-connection.js). */
  connection: /** @type {import('./cloud-connection.js').Connection} */ ('idle'),
  /** What the git step starts with: `'notEmpty'` or `'noLogbook'` shows the repository error at once (development and tests). */
  gitProblem: /** @type {''|'notEmpty'|'noLogbook'} */ (''),
  /** The WebDAV or Nextcloud form; `error` is `'unreachable'`, `'denied'` or empty. Nothing is kept: the password is cleared when used. */
  webdav: { url: '', user: '', password: '', error: '' },
  /**
   * The Benthic server sign-in (release edition, tasks 2026-11-16-259 and 260). Only the address and the code live
   * here, and only while the screens are open; the session itself goes to the platform's secure storage.
   * `error` is what the code screen tells; `resendAt` and `lockedUntil` are times (ms) of the countdown and the lock.
   */
  server: {
    email: '',
    emailError: false,
    code: '',
    error: /** @type {''|'WRONG_CODE'|'CODE_EXPIRED'|'TOO_MANY_ATTEMPTS'} */ (''),
    resendAt: 0,
    lockedUntil: 0,
    /** What « Réessayer » of « Le serveur ne répond pas » repeats; here because each step mounts its screen anew. */
    retry: /** @type {(() => Promise<void>)|null} */ (null),
    /**
     * What that screen says (lib/failure-kind.js): « Le serveur ne répond pas » only when the server gave no answer (`unreachable`),
     * « Erreur du serveur » when it answered with an error (`server`), « Erreur de l’app » when the app failed on this device (`local`).
     */
    failure: /** @type {'unreachable'|'server'|'local'} */ ('unreachable'),
  },
  /**
   * Creating a logbook on the Benthic server (task 2026-11-17-266). `source` is what is sent: the logbook already on
   * the device, a Subsurface file (read by the core, then sent from it; the desktop window's « Importer un carnet »), or
   * nothing (`blank`, an empty logbook); `done` of `total` dives are on the server; `sent`: how far the last upload went (0 to 1), which « Envoi interrompu » draws.
   * @type {{
   *   source: ''|'device'|'file'|'blank',
   *   file: File|null,
   *   name: string,
   *   total: number,
   *   done: number,
   *   sent: number,
   *   deviceReady: boolean,
   *   fresh: boolean,
   *   dropDevice: boolean,
   *   retry: (() => void)|null,
   * }}
   * `dropDevice`: « Ne pas conserver » of « Conserver votre carnet ? » (inbox task 2026-12-15-603): once the empty logbook is
   * made on the server, the device's own logbook is removed from the app.
   */
  create: { source: '', file: null, name: '', total: 0, done: 0, sent: 0, deviceReady: false, fresh: false, dropDevice: false, retry: null },
  /**
   * « Quel carnet gardez-vous ? » (to-do #347, lib/two-logbooks.js): the account and this device each hold a different
   * logbook. `phase`: the choice, one of the two ways running, its end, or the failure. `pick`: the card picked; `way`: the
   * way that ran last (« Réessayer » goes back to the choice with it picked). `account` and `device`: what each card says.
   * `file`: the .benthic file the device's logbook was written to (kept by « Réessayer », never written twice). `stage`:
   * the step of the way running; `progress`: the download's (lib/server-download-progress.js); `sent`: the push's (0 to 1)
   * and `objects` its count. `single`: « Conserver votre carnet ? » (inbox task 2026-12-15-603), the account holds no logbook
   * and only the device's card is shown. `exporting`: the card whose « Exporter ce carnet » runs.
   */
  two: newTwoLogbooks(),
  /**
   * The signed-in account of the Benthic+ screens: the address shown on « Votre carnet est prêt » and the counts. `purchased`: a
   * purchase kept the account's session on the device, so « Bienvenue dans Benthic+ » goes on to its logbook (lib/benthic-plus-purchase.js).
   */
  plus: { email: '', purchased: false, counts: { dives: 0, sites: 0, gear: 0, certifications: 0, known: true } },
  /** The cloud account connected (idea #74: always empty until the cloud is built). */
  account: '',
  /** @type {FoundLogbook[]} */
  found: [],
  /** @type {ImportSource|null} */
  source: null,
  /** The divelogs.de form and its progress; the password is cleared as soon as it is used. */
  divelogs: {
    user: '',
    password: '',
    total: 0,
    done: 0,
    phase: /** @type {'download'|'read'} */ ('download'),
    /** The read step's bar, 0..1 (first-launch-import.js, readFraction). */
    read: 0,
    error: '',
    /** The download stopped on a lost connection with part of the dives kept (« Téléchargement interrompu »). */
    interrupted: false,
    /** What a resumable download keeps for « Reprendre » (first-launch-import.js). */
    progress: newDownloadProgress(),
  },
});

/**
 * The state of « Quel carnet gardez-vous ? » before anything is known.
 * @returns {{
 *   phase: 'choose'|'account'|'device'|'accountDone'|'deviceDone'|'failed',
 *   single: boolean,
 *   exporting: ''|'account'|'device',
 *   pick: ''|'account'|'device',
 *   way: ''|'account'|'device',
 *   account: { name: string, dives: number, sites: number, last: string, changed?: string },
 *   device: { name: string, dives: number, sites: number, last: string, changed?: string },
 *   fileName: string,
 *   file: { name: string, place: 'downloads'|'files' }|null,
 *   stage: ''|'saving'|'download'|'removing'|'connect'|'send',
 *   progress: import('./server-download-progress.js').ServerDownloadProgress,
 *   sent: number,
 *   objects: { n: number, total: number },
 * }}
 */
export function newTwoLogbooks() {
  return {
    phase: 'choose',
    single: false,
    exporting: '',
    pick: '',
    way: '',
    account: { name: '', dives: 0, sites: 0, last: '' },
    device: { name: '', dives: 0, sites: 0, last: '' },
    fileName: '',
    file: null,
    stage: '',
    progress: { step: 'listing', received: 0 },
    sent: 0,
    objects: { n: 0, total: 0 },
  };
}

/** The logbook's name as first offered (« Mon carnet »): it follows the language until the diver types another. */
let defaultName = flow.name;
onLanguageChange(() => {
  if (flow.name === defaultName) flow.name = defaultName = t('welcomeSteps.defaultName');
});

/** @returns {Step} */
export function currentStep() {
  return flow.stack[flow.stack.length - 1];
}

/** @param {string} choice a key of FORWARD in first-launch-steps.js */
export function go(choice) {
  flow.direction = 'forward';
  flow.connection = 'idle';
  flow.stack = forward(flow.stack, choice);
}

/**
 * The top step replaced by another (the upload and its stops follow one another).
 * @param {Step} step
 */
export function goReplace(step) {
  flow.direction = 'forward';
  flow.stack = replaceTop(flow.stack, step);
}

/**
 * What is sent when the account holds no logbook (Christian, 9 December 2026; lib/server-create.js): the device's logbook when
 * it has dives, else an empty logbook under the default name. `drop`: « Ne pas conserver » (inbox task 2026-12-15-603), an
 * empty logbook replaces the device's, which is removed from the app once the empty one is on the server.
 * @param {{ name: string, dives: number }|null} device the logbook on this device
 * @param {{ drop?: boolean }} [options]
 */
export function prepareServerLogbook(device, { drop = false } = {}) {
  const send = !drop && afterServerLookup({ serverHasLogbook: false, deviceDives: device?.dives ?? 0 }) === 'send';
  Object.assign(flow.create, {
    source: send ? 'device' : 'blank',
    file: null,
    name: send && device ? device.name : t('welcomeSteps.defaultName'),
    total: send && device ? device.dives : 0,
    done: 0,
    sent: 0,
    deviceReady: false,
    dropDevice: drop && !!device,
    retry: null,
  });
}

/**
 * A signed-in account without a logbook: the upload starts (the device's logbook, or an empty one; with `drop`, an empty one
 * that replaces the device's).
 * @param {{ name: string, dives: number }|null} device the logbook on this device
 * @param {{ drop?: boolean }} [options]
 */
export function goServerLogbook(device, options) {
  prepareServerLogbook(device, options);
  flow.direction = 'forward';
  flow.stack = enterSend(flow.stack);
}

/** A signed-in account without a subscription: the offer. */
export function goOffer() {
  flow.direction = 'forward';
  flow.stack = enterOffer(flow.stack);
}

/** A purchase confirmed right after the e-mail code (« S’abonner » of the free account sheet): « Bienvenue dans Benthic+ ». */
export function goWelcome() {
  flow.direction = 'forward';
  flow.stack = enterWelcome(flow.stack);
}

/** Development only (simulated Google sign-in): a subscribed account goes to the download. */
export function goDownload() {
  flow.direction = 'forward';
  flow.stack = enterDownload(flow.stack);
}

/** « Retour »: one step back, the transition played backwards. */
export function goBack() {
  flow.direction = 'back';
  flow.connection = 'idle';
  flow.stack = back(flow.stack);
}

/** « Changer de compte »: back to an earlier step of the stack. @param {Step} step */
export function goBackTo(step) {
  flow.direction = 'back';
  flow.connection = 'idle';
  flow.stack = backToStep(flow.stack, step);
}

/** The pencil of the page title: back to the field of the logbook's name. */
export function editName() {
  flow.direction = 'back';
  flow.connection = 'idle';
  flow.stack = backToName(flow.stack);
}

/**
 * The import is read: « Nouveau carnet » with its summary, the form and progress screens left behind.
 * @param {ImportSource} source
 */
export function importIsRead(source) {
  flow.source = source;
  flow.name = source.name;
  flow.direction = 'forward';
  flow.stack = importRead(flow.stack);
}

/**
 * The logbook's menu and the account sheet: the first launch opens at that step, with a « Retour » on its first screen that
 * leaves it. « Nouveau carnet » and « Importer un carnet… » (task 2026-12-07-535) replace the open logbook at the end
 * (`replace`); « Importer un carnet… » brings the file the diver picked (`file`), read as on the import step.
 * `intoOpen`: the dives read are added to the open logbook (the divelogs.de form of the empty logbook).
 * @param {'open'|'new'|'import'|'offer'|'signIn'|'move'|'subscribe'|'welcome'|'divelogs'} first
 * @param {{ replace?: boolean, file?: File|null, intoOpen?: boolean }} [options]
 */
export function enterFromMenu(first, { replace = false, file = null, intoOpen = false } = {}) {
  resetFlow();
  flow.origin = 'menu';
  flow.stack = menuEntry(first);
  flow.replace = replace;
  flow.menuFile = file;
  flow.intoOpen = intoOpen;
}

/** Forgets what was typed or brought (the first launch closes, or the diver starts over). */
export function resetFlow() {
  flow.origin = '';
  flow.replace = false;
  flow.intoOpen = false;
  flow.menuFile = null;
  flow.returnTo = '';
  flow.plusMode = '';
  flow.subscribe = false;
  flow.reconnect = false;
  flow.lookupFailed = false;
  flow.fromPlanSheet = false;
  flow.reopenPlanSheet = false;
  flow.desktopAccess = false;
  flow.stack = ['start'];
  flow.direction = 'forward';
  flow.name = defaultName = t('welcomeSteps.defaultName');
  flow.service = '';
  flow.account = '';
  flow.connection = 'idle';
  flow.gitProblem = '';
  Object.assign(flow.webdav, { url: '', user: '', password: '', error: '' });
  Object.assign(flow.server, { email: '', emailError: false, code: '', error: '', resendAt: 0, lockedUntil: 0, retry: null, failure: 'unreachable' });
  flow.found = [];
  flow.source = null;
  Object.assign(flow.create, { source: '', file: null, name: '', total: 0, done: 0, sent: 0, deviceReady: false, fresh: false, dropDevice: false, retry: null });
  flow.two = newTwoLogbooks();
  Object.assign(flow.plus, { email: '', purchased: false, counts: { dives: 0, sites: 0, gear: 0, certifications: 0, known: true } });
  Object.assign(flow.divelogs, { user: '', password: '', total: 0, done: 0, phase: 'download', read: 0, error: '', interrupted: false, progress: newDownloadProgress() });
}

// Development builds only: lets a headless check put the first launch in any state.
if (import.meta.env?.DEV && typeof window !== 'undefined') /** @type {any} */ (window).__firstLaunch = flow;
