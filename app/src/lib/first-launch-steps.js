// @ts-check
// The steps of the release edition's first launch (task 2026-11-15-218) as a small machine: the
// stack of steps shown, one push per « forward », one pop per « Retour ». Pure, so that node:test
// can check the order of every path.
//
// Paths:
//   start → new (the name; « Créer le carnet » makes the logbook on the device; task 2026-11-17-263) |
//     cloudService → cloudConnect → cloudConnected | webdav | git (reached from the open and git-link paths)
//   (iCloud Drive, iPhone and macOS only: cloudService → cloudConnected, no sign-in; tasks 2026-11-16-228 and 261)
//   start → import → (file | importDivelogs → importProgress) → importNew (the name; « Importer le carnet » creates it on the device)
//   (a .benthic file, task 2026-11-23-360: importNew → importBenthic, the progress; it ends the first launch, or goes back to `import` with the red banner)
//   (a dive file, task 2026-12-16-609: importNew → importFile, its progress; it ends the first launch, or goes back to importNew)
//   (The beta's « open » step now offers the Benthic server only, decided on 18 November 2026: no screen sends to the
//   cloud-drive and git steps below any more; their transitions stay for the desktop paths and the tests.)
//   start → open → (openCloudService → openCloudConnect → openCloudConnected → openChoose | openWebdav | openGit)
//   open → server → serverCode → serverDownload (the Benthic server, tasks 2026-11-16-259 and 260; its
//     e-mail step is `server`; « Le serveur ne répond pas » is `serverOffline`, over the step that failed)
//   start → signIn → benthicPlusConnect (« Se connecter ou créer un compte ») → email → server → serverCode → a subscribed
//     account: serverDownload → benthicPlusReady (« Votre carnet est prêt »), or createSend when the account holds no
//     logbook (9 December 2026: no choice screen any more; the device's logbook is sent, or an empty one is created, see
//     lib/server-create.js; createSend → createInterrupted | createOffline | createFailed), or serverTwoLogbooks when the
//     account and this device each hold a different logbook (« Quel carnet gardez-vous ? », to-do #347: its choice, the two
//     ways, their ends and the failure are phases of that one step, lib/two-logbooks.js); any other account: benthicPlusOffer
//   The desktop window's « Commencer un carnet sur cet ordinateur » (Benthic+) opens createName (→ createOffline).
//   start → discover → benthicPlusOffer (« Benthic+, l'offre ») → welcome → benthicPlusWelcome (after a purchase) → benthicPlusReady
//   benthicPlusOffer → benthicPlusAll (« Tout ce qui est inclus », task 2026-11-19-295): « Retour » returns to the offer.
//   Both entries (`signIn`, `discover`) are the choices of the first step; « Continuer sans compte » and
//   « Continuer sans abonnement » go back to it and create nothing (task 2026-11-17-265).
//
// The connection to a cloud service (« Se connecter », in progress, refused) is not a step: it is the
// state of the connect step (lib/cloud-connection.js), so that « Retour » leaves it in one move.

/**
 * @typedef {'start'|'new'|'cloudService'|'cloudConnect'|'cloudConnected'|'webdav'|'git'
 *   |'import'|'importDivelogs'|'importProgress'|'importNew'|'importBenthic'|'importFile'
 *   |'open'|'openCloudService'|'openCloudConnect'|'openCloudConnected'|'openChoose'|'openWebdav'|'openGit'
 *   |'server'|'serverCode'|'serverOffline'|'serverDownload'|'serverTwoLogbooks'
 *   |'benthicPlusConnect'|'benthicPlusOffer'|'benthicPlusAll'|'benthicPlusReady'|'benthicPlusWelcome'|'benthicPlusPair'
 *   |'createName'|'createSend'|'createInterrupted'|'createOffline'|'createFailed'} Step
 */

/** The steps that hold the name field: the pencil of the later steps goes back to the last of them. */
const NAME_STEPS = /** @type {Step[]} */ (['new', 'importNew']);

/** The steps after the name, where the logbook's name is the page title. */
const TITLED_STEPS = /** @type {Step[]} */ (['cloudService', 'cloudConnect', 'cloudConnected', 'webdav', 'git']);

/** @type {Record<string, Step>} */
const FORWARD = {
  'start:create': 'new',
  'start:import': 'import',
  'start:open': 'open',
  'new:cloud': 'cloudService',
  'new:git': 'git',
  'importNew:cloud': 'cloudService',
  'importNew:git': 'git',
  'cloudService:service': 'cloudConnect',
  'cloudService:webdav': 'webdav',
  'cloudService:icloud': 'cloudConnected',
  'cloudConnect:connected': 'cloudConnected',
  'import:divelogs': 'importDivelogs',
  'importDivelogs:submit': 'importProgress',
  'import:file': 'importNew',
  // A .benthic file (the full export): « Importer le carnet » of « Nouveau carnet » opens its progress, which has no « Retour ».
  'importNew:benthic': 'importBenthic',
  // A dive file: the same, its own progress (task 2026-12-16-609).
  'importNew:importing': 'importFile',
  'open:cloud': 'openCloudService',
  'open:git': 'openGit',
  'open:server': 'server',
  'server:code': 'serverCode',
  'server:offline': 'serverOffline',
  'serverCode:offline': 'serverOffline',
  'serverDownload:offline': 'serverOffline',
  'serverCode:session': 'serverDownload',
  'start:signIn': 'benthicPlusConnect',
  'start:discover': 'benthicPlusOffer',
  'benthicPlusConnect:email': 'server',
  'benthicPlusOffer:welcome': 'benthicPlusWelcome',
  'benthicPlusOffer:all': 'benthicPlusAll',
  'benthicPlusOffer:signIn': 'benthicPlusConnect',
  'benthicPlusWelcome:next': 'benthicPlusReady',
  'serverDownload:ready': 'benthicPlusReady',
  'serverTwoLogbooks:pair': 'benthicPlusPair',
  // A device without the account's data key (task 2026-11-23-348): the pairing step comes before « Votre carnet est prêt ».
  'serverDownload:pair': 'benthicPlusPair',
  'benthicPlusPair:ready': 'benthicPlusReady',
  'createName:offline': 'createOffline',
  'openCloudService:service': 'openCloudConnect',
  'openCloudService:webdav': 'openWebdav',
  'openCloudService:icloud': 'openCloudConnected',
  'openCloudConnect:connected': 'openCloudConnected',
  'openCloudConnected:list': 'openChoose',
  'openChoose:createHere': 'cloudConnected',
  'webdav:openLink': 'open',
  'git:openLink': 'open',
  'openGit:createLink': 'new',
};

/**
 * The step a choice leads to; undefined when the choice ends the first launch (« device », a
 * created or opened logbook) or does not exist at this step.
 * @param {Step} step
 * @param {string} choice
 * @returns {Step|undefined}
 */
export function nextStep(step, choice) {
  return FORWARD[`${step}:${choice}`];
}

/**
 * @param {Step[]} stack
 * @param {string} choice
 * @returns {Step[]} the stack with the next step pushed (unchanged when the choice leads nowhere)
 */
export function forward(stack, choice) {
  const next = nextStep(stack[stack.length - 1], choice);
  if (!next) return stack;
  return [...stack, next];
}

/**
 * « Retour »: one step back (never below the first screen).
 * @param {Step[]} stack
 * @returns {Step[]}
 */
export function back(stack) {
  return stack.length > 1 ? stack.slice(0, -1) : stack;
}

/**
 * « Changer de compte » of « Aucun carnet dans ce compte »: back to the given step, when it is in the stack.
 * @param {Step[]} stack
 * @param {Step} step
 * @returns {Step[]}
 */
export function backToStep(stack, step) {
  const at = stack.lastIndexOf(step);
  return at >= 0 ? stack.slice(0, at + 1) : stack;
}

/**
 * The pencil of the page title: back to the step that holds the name field.
 * @param {Step[]} stack
 * @returns {Step[]}
 */
export function backToName(stack) {
  for (let i = stack.length - 1; i >= 0; i--) if (NAME_STEPS.includes(stack[i])) return stack.slice(0, i + 1);
  return stack;
}

/**
 * The divelogs.de import is read: the form and the progress screen are left, so that « Retour »
 * from « Nouveau carnet » goes to « Importer un carnet ».
 * @param {Step[]} stack
 * @returns {Step[]}
 */
export function importRead(stack) {
  const at = stack.indexOf('importDivelogs');
  return [...(at >= 0 ? stack.slice(0, at) : stack), 'importNew'];
}

/** @param {Step} step */
export function hasLogbookTitle(step) {
  return TITLED_STEPS.includes(step);
}

/**
 * Whether the step shows a « Retour »: not the first screen, not the running import (it has « Annuler »). The
 * first screen has one when the first launch was entered from the logbook's menu (« Nouveau carnet »,
 * « Importer un carnet… »): it leaves the first launch and the logbook stays as it was.
 * @param {Step} step
 * @param {boolean} [leavable] the first launch can be left
 */
export function hasBack(step, leavable = false) {
  if (step === 'start') return leavable;
  return !NO_BACK.includes(step);
}

/**
 * The steps with no « Retour »: a running import or download (they have « Annuler »), the upload and its two stops
 * (« Ne pas attendre », « Reprendre l'envoi », « Revenir à l'accueil »), « Quel carnet gardez-vous ? » (« Annuler la
 * connexion » signs out, never a gesture), and the end of the Benthic+ screens, which leave through their own buttons.
 */
const NO_BACK = /** @type {Step[]} */ (['importProgress', 'importBenthic', 'importFile', 'serverDownload', 'serverTwoLogbooks', 'createSend', 'createInterrupted', 'createOffline', 'createFailed', 'benthicPlusOffer', 'benthicPlusReady', 'benthicPlusWelcome', 'benthicPlusPair']);

/**
 * What the system Back (Android back key and gesture, predictive back; the iOS left-edge swipe) does on a step. It does
 * what the on-screen « Retour » does, and never goes where it must not:
 *   - the first step leaves the first launch when it was entered from the logbook's menu, else sends the app to the
 *     background (the first launch cannot be dismissed);
 *   - a step with a « Retour » goes one step back (the stack already cuts the steps that must not be re-entered: after an
 *     e-mail code the stack holds the address step, never the spent code step, see `enterSend` and `enterOffer`);
 *   - a running import, download or upload presses its own « Annuler » (`cancel`);
 *   - the offer presses « Continuer sans abonnement » (`without`: back to the first step, nothing was created);
 *   - the end screens (purchase done, health, ready) and the stops of an upload do nothing (`ignore`): what was
 *     created or bought is not undone by a gesture.
 * @param {Step[]} stack
 * @param {boolean} fromMenu the first launch was entered from the logbook's menu
 * @returns {{ kind: 'minimize'|'leave'|'back'|'cancel'|'without'|'ignore', selector?: string }}
 */
export function systemBack(stack, fromMenu) {
  const step = stack[stack.length - 1];
  if (step === 'start') return { kind: fromMenu && stack.length === 1 ? 'leave' : 'minimize' };
  if (leavesFirstLaunch(stack, fromMenu)) return { kind: 'leave' };
  if (CANCEL_BUTTON[step]) return { kind: 'cancel', selector: CANCEL_BUTTON[step] };
  if (step === 'benthicPlusOffer') return stack.length > 1 ? { kind: 'without' } : { kind: 'ignore' };
  if (NO_BACK.includes(step)) return { kind: 'ignore' };
  return { kind: 'back' };
}

/** The « Annuler » button of the steps that have no « Retour » (it stops what is running). */
const CANCEL_BUTTON = /** @type {Record<string, string>} */ ({
  importProgress: '.bc-first-launch-divelogs--cancel',
  importBenthic: '.bc-first-launch-benthic--cancel',
  importFile: '.bc-first-launch-benthic--cancel',
  serverDownload: '.bc-first-launch-server--cancel',
  createSend: '.bc-server-create--text',
});

/**
 * A signed-in account that holds no logbook (9 December 2026): the upload starts at once, over the address step (the device's
 * logbook, or an empty one; lib/server-create.js). No « Retour »; the system Back presses « Ne pas attendre ».
 * @param {Step[]} stack
 * @returns {Step[]}
 */
export function enterSend(stack) {
  return [...cutAtServer(stack), 'createSend'];
}

/**
 * An account without a subscription: the offer, over the address step.
 * @param {Step[]} stack
 * @returns {Step[]}
 */
export function enterOffer(stack) {
  return [...cutAtServer(stack), 'benthicPlusOffer'];
}

/** The stack up to and including its last address step; the whole stack when it has none. @param {Step[]} stack */
function cutAtServer(stack) {
  const at = stack.lastIndexOf('server');
  return at >= 0 ? stack.slice(0, at + 1) : stack;
}

/**
 * The purchase confirmed right after the e-mail code (« S'abonner » of the free account sheet, 10 December 2026): « Bienvenue
 * dans Benthic+ », over the address step, as after a purchase on the offer.
 * @param {Step[]} stack
 * @returns {Step[]}
 */
export function enterWelcome(stack) {
  return [...cutAtServer(stack), 'benthicPlusWelcome'];
}

/**
 * Development only (simulated Google sign-in): a subscribed account goes straight to the download, over the address step so
 * that the steps after it sit over the address step, as after an e-mail code.
 * @param {Step[]} stack
 * @returns {Step[]}
 */
export function enterDownload(stack) {
  const at = stack.lastIndexOf('benthicPlusConnect');
  const base = at >= 0 ? stack.slice(0, at + 1) : cutAtServer(stack);
  return [...base, 'server', 'serverDownload'];
}

/**
 * The top step replaced by another one (the upload and its stops follow one another without growing the stack).
 * @param {Step[]} stack
 * @param {Step} step
 * @returns {Step[]}
 */
export function replaceTop(stack, step) {
  return [...stack.slice(0, -1), step];
}

/**
 * The stack of the first launch entered from the logbook's menu: « Nouveau carnet » opens the name step, « Importer un
 * carnet… » the import step (the file is picked first, task 2026-12-07-535), both above the first screen. `open` (« Ouvrir mon
 * carnet Benthic ») is no longer reached from the menu; it stays for a later merge. The free account sheet (task 2026-11-18-281)
 * opens the offer (« S'abonner ») or « Se connecter ou créer un compte » (« Se connecter »). « Envoyer le carnet au serveur »
 * (`move`) starts the upload of the device's logbook (lib/open-offer.svelte.js). « S'abonner » of the free sheet (`subscribe`,
 * 10 December 2026) opens the e-mail sign-in; `welcome` follows a purchase made from the sheet. « Télécharger depuis
 * divelogs.de » of the empty logbook (`divelogs`, 12 December 2026) opens the divelogs.de form, its dives go into that logbook.
 * @param {'open'|'new'|'import'|'offer'|'signIn'|'move'|'subscribe'|'welcome'|'divelogs'} first
 * @returns {Step[]}
 */
export function menuEntry(first) {
  if (first === 'move') return ['start', 'createSend'];
  // « S'abonner » of the free account sheet without a signed-in account (Christian, 10 December 2026): the e-mail sign-in
  // « Votre compte Benthic », then the store's purchase sheet at once (lib/subscribe-direct.svelte.js).
  if (first === 'subscribe') return ['start', 'server'];
  // The purchase made from the account sheet of a signed-in account: « Bienvenue dans Benthic+ », then the usual steps.
  if (first === 'welcome') return ['start', 'benthicPlusWelcome'];
  if (first === 'offer') return ['start', 'benthicPlusOffer'];
  if (first === 'signIn') return ['start', 'benthicPlusConnect'];
  if (first === 'divelogs') return ['start', 'importDivelogs'];
  return ['start', first];
}

/**
 * Whether the offer shows « Déjà abonné ? Se connecter »: not right after a sign-in (the stack holds the address step
 * then), where the diver is already signed in (task 2026-11-18-281).
 * @param {Step[]} stack
 */
export function offerShowsSignIn(stack) {
  return !stack.includes('server');
}

/**
 * Whether « Retour » (or « Continuer sans compte ») on this stack leaves the first launch: it was entered from the
 * logbook's menu on one of the Benthic+ screens or on the divelogs.de form of the empty logbook, with nothing before it but
 * the first screen.
 * @param {Step[]} stack
 * @param {boolean} fromMenu
 */
export function leavesFirstLaunch(stack, fromMenu) {
  return fromMenu && stack.length <= 2 && stack[0] === 'start' && (stack[1] === 'benthicPlusOffer' || stack[1] === 'benthicPlusAll' || stack[1] === 'benthicPlusConnect' || stack[1] === 'server' || stack[1] === 'importDivelogs');
}

/**
 * With exactly one logbook found the app opens it without the list.
 * @param {unknown[]} found
 * @returns {'list'|'open'|'none'}
 */
export function chooseOutcome(found) {
  return found.length === 0 ? 'none' : found.length === 1 ? 'open' : 'list';
}
