// Creating a logbook on the Benthic server and the Benthic+ screens (tasks 2026-11-17-265 and 266): the format
// writer, the upload and its resume after a cut connection, what follows when the account holds no logbook, where an account goes after the code, the
// inert billing seams, the steps and their order, and the texts. The screens are read from their source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterServerLookup, readDeviceLogbook, stopScreen } from '../../app/src/lib/server-create.js';
import { afterSignIn, summaryRows } from '../../app/src/lib/benthic-plus.js';
import { purchaseSubscription, signInWithApple, signInWithGoogle } from '../../app/src/lib/benthic-plus-billing.js';
import { back, enterOffer, enterSend, forward, hasBack, leavesFirstLaunch, menuEntry, replaceTop, systemBack } from '../../app/src/lib/first-launch-steps.js';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const langs = Object.fromEntries(['fr', 'en'].map((l) => [l, JSON.parse(read(`i18n/${l}.json`))]));

// 10 December 2026: the account's repository held Benthic's branch `benthic` (the account key, written at the sign-in),
// the core refused the creation (NOT_EMPTY) and the screen said « Serveur injoignable » with the server answering.
test('an upload that stopped: « Serveur injoignable » only when the server could not be reached', () => {
  assert.equal(stopScreen('UNREACHABLE', false), 'createOffline');
  for (const code of ['NOT_EMPTY', 'REFUSED', 'SERVER', 'FAILED']) assert.equal(stopScreen(code, false), 'createFailed', code);
  for (const code of ['UNREACHABLE', 'SERVER', 'FAILED']) assert.equal(stopScreen(code, true), 'createInterrupted', code);
  const screen = read('components/FirstLaunchServerCreate.svelte');
  assert.match(screen, /goReplace\(screen\)/);
  assert.match(screen, /step === 'createFailed'[\s\S]*serverCreate\.failedTitle[\s\S]*serverCreate\.failedHelp[\s\S]*serverSteps\.backHome[\s\S]*serverSteps\.retry/);
  for (const lang of ['fr', 'en']) {
    assert.ok(langs[lang].serverCreate.failedTitle && langs[lang].serverCreate.failedHelp, lang);
    assert.ok(langs[lang].serverSteps.serverErrorTitle && langs[lang].serverSteps.serverErrorHelp, lang);
  }
  assert.equal(langs.fr.serverCreate.failedTitle, 'Carnet non créé');
});

// --- What follows the sign-in, and the steps ------------------------------------------------------------------

// Christian, 9 December 2026: « Aucun carnet sur votre compte » is gone; the app decides by itself.
test('after a sign-in the app decides: send the device’s logbook, create an empty one, or download the server’s', () => {
  // 1. Nothing on the server, dives on the device: the device's logbook is sent.
  assert.equal(afterServerLookup({ serverHasLogbook: false, deviceDives: 312 }), 'send');
  assert.equal(afterServerLookup({ serverHasLogbook: false, deviceDives: 1 }), 'send');
  // 2. Nothing on the server, no logbook on the device or one without dives: an empty logbook on the server.
  assert.equal(afterServerLookup({ serverHasLogbook: false, deviceDives: 0 }), 'blank');
  // 3. A logbook on the server, none on the device: it is downloaded, as before.
  assert.equal(afterServerLookup({ serverHasLogbook: true, deviceDives: 0 }), 'download');
  // 4. Both hold a logbook: « Quel carnet gardez-vous ? » (to-do #347, 10 December 2026; tests/app/two-logbooks.test.mjs).
  assert.equal(afterServerLookup({ serverHasLogbook: true, deviceDives: 312 }), 'choose');
});

test('the device’s logbook is read with its name and its number of dives, null when there is none', async () => {
  // Its sites and its latest dive too, for the card of « Quel carnet gardez-vous ? » (to-do #347).
  // `changed`: when the logbook last changed, as the platform says it (inbox task 2026-12-15-603); '' when it does not.
  assert.deepEqual(await readDeviceLogbook({ listDives: async () => ({ exists: true, dives: [{}, {}, {}] }) }, 'Mon carnet'), { name: 'Mon carnet', dives: 3, sites: 0, last: '', changed: '' });
  assert.deepEqual(await readDeviceLogbook({ listDives: async () => ({ exists: true, dives: [] }) }, 'Mon carnet'), { name: 'Mon carnet', dives: 0, sites: 0, last: '', changed: '' });
  const at = new Date(2026, 11, 1, 9, 30).getTime();
  const changed = await readDeviceLogbook({ listDives: async () => ({ exists: true, dives: [{}] }), deviceLog: async () => ({ exists: true, changed: at }) }, 'Mon carnet');
  assert.equal(changed?.changed, '2026-12-01T09:30:00');
  const unknown = await readDeviceLogbook({ listDives: async () => ({ exists: true, dives: [{}] }), deviceLog: async () => { throw new Error('old plugin'); } }, 'Mon carnet');
  assert.equal(unknown?.changed, '');
  assert.equal(await readDeviceLogbook({ listDives: async () => ({ exists: false, dives: [] }) }, 'Mon carnet'), null);
  assert.equal(await readDeviceLogbook({ listDives: async () => { throw new Error('no core'); } }, 'Mon carnet'), null);
});

test('no choice screen: a sign-in without a logbook on the server goes straight to the upload', () => {
  const server = read('components/FirstLaunchServer.svelte');
  assert.match(server, /if \(!activationNoLogbook\(\)\) \{[\s\S]*?goServerLogbook\(device\);/);
  assert.doesNotMatch(server, /goCreate/);
  const flow = read('lib/first-launch.svelte.js');
  assert.match(flow, /source: send \? 'device' : 'blank'/);
  const screen = read('components/FirstLaunchServerCreate.svelte');
  assert.doesNotMatch(screen, /createChoice|ReleaseChoiceRow/);
  assert.match(screen, /await createServerLogbook\(BenthicCore, access, \{ source: 'blank' \}\);/);
  // « Envoyer le carnet au serveur » (the backup screen) starts the same upload.
  assert.match(read('lib/open-offer.svelte.js'), /enterFromMenu\('move'\);\s*prepareServerLogbook\(device\);/);
  for (const lang of ['fr', 'en']) for (const key of ['title', 'lead', 'blankTitle', 'importTitle', 'sendTitle', 'sendHelp']) assert.equal(langs[lang].serverCreate[key], undefined, `${lang}: ${key}`);
});

test('the creation steps follow the mock-ups and the upload has no « Retour »', () => {
  let stack = ['start', 'server', 'serverCode', 'serverDownload'];
  stack = enterSend(stack);
  assert.deepEqual(stack, ['start', 'server', 'createSend']);
  assert.deepEqual(back(stack), ['start', 'server']);
  assert.deepEqual(forward(['start', 'createName'], 'offline').at(-1), 'createOffline');
  assert.deepEqual(replaceTop(stack, 'createInterrupted'), ['start', 'server', 'createInterrupted']);
  for (const step of ['createSend', 'createInterrupted', 'createOffline', 'createFailed', 'benthicPlusOffer', 'benthicPlusReady', 'benthicPlusWelcome']) assert.equal(hasBack(step), false, step);
  for (const step of ['createName', 'benthicPlusConnect', 'server']) assert.equal(hasBack(step), true, step);
  // The system Back presses « Ne pas attendre », after a sign-in and from the account sheet alike.
  assert.equal(systemBack(stack, false).kind, 'cancel');
  assert.deepEqual(menuEntry('move'), ['start', 'createSend']);
  assert.equal(leavesFirstLaunch(menuEntry('move'), true), false);
  assert.equal(systemBack(menuEntry('move'), true).kind, 'cancel');
  // « Ne pas attendre » before anything was sent: the first launch closes when it came from a menu, else its first step.
  const steps = read('components/FirstLaunchSteps.svelte');
  assert.match(steps, /function serverStopped\(\) \{\s*logbook\.welcomeHold = false;\s*if \(flow\.origin === 'menu'\) leave\(\);\s*else goBackTo\('start'\);/);
  assert.match(read('components/FirstLaunchServerCreate.svelte'), /if \(c\.deviceReady\) onlater\(\);\s*else onstop\(\);/);
});

test('the two entries of the first step, and the way of the offer', () => {
  assert.deepEqual(forward(['start'], 'signIn'), ['start', 'benthicPlusConnect']);
  assert.deepEqual(forward(['start'], 'discover'), ['start', 'benthicPlusOffer']);
  assert.deepEqual(forward(['start', 'benthicPlusConnect'], 'email'), ['start', 'benthicPlusConnect', 'server']);
  assert.deepEqual(forward(['start', 'benthicPlusOffer'], 'welcome').at(-1), 'benthicPlusWelcome');
  assert.deepEqual(forward(['start', 'benthicPlusOffer', 'benthicPlusWelcome'], 'next').at(-1), 'benthicPlusReady');
  assert.deepEqual(enterOffer(['start', 'benthicPlusConnect', 'server', 'serverCode']), ['start', 'benthicPlusConnect', 'server', 'benthicPlusOffer']);
  assert.deepEqual(forward(['start', 'benthicPlusConnect', 'server', 'serverCode', 'serverDownload'], 'ready').at(-1), 'benthicPlusReady');
});

// --- Benthic+ --------------------------------------------------------------------------------------------

test('a subscribed account goes to its logbook, any other one to the offer', () => {
  assert.equal(afterSignIn({ subscribed: true }), 'download');
  assert.equal(afterSignIn({ subscribed: false }), 'offer');
  assert.equal(afterSignIn({}), 'offer');
  assert.equal(afterSignIn(undefined), 'offer');
});

test('an account without a subscription keeps nothing on the device', () => {
  const source = read('components/FirstLaunchServer.svelte');
  // « S’abonner » of the account sheet (10 December 2026) shares the branch: the offer or the store's purchase sheet.
  const offer = source.indexOf('afterSubscribeSignIn(session.user, desktopApp, flow.subscribe)');
  const save = source.indexOf('saveServerSession(session)');
  assert.ok(offer > 0 && save > offer, 'the offer is chosen before the session is saved');
  assert.match(source.slice(offer, save), /goOffer\(\);\s*return;/);
});

test('Google, Apple and the purchase answer « unavailable » without their bridge: one function each, nothing is bought or created', async () => {
  assert.deepEqual(await signInWithGoogle(), { status: 'unavailable' });
  assert.deepEqual(await signInWithApple(), { status: 'unavailable' });
  assert.deepEqual(await purchaseSubscription(), { status: 'unavailable' });
  const billing = read('lib/benthic-plus-billing.js');
  assert.doesNotMatch(billing, /^import /m, 'no native dependency');
  const screen = read('components/FirstLaunchBenthicPlus.svelte');
  assert.match(screen, /signInWithGoogle\(googleBridge\(BenthicCore, platform, providerConfig\(\)\), issueNonce\)/);
  // The purchase gets a store only in the iPhone, iPad and Android apps (tests/app/benthic-plus-billing.test.mjs).
  // Task 2026-12-22-648: with the product chosen on the offer's cards (the yearly subscription or Benthic+ for life); task 651: Benthic+
  // for life at 30 % off for a Benthic Desktop account.
  assert.match(screen, /purchaseSubscription\(await billing\(\), chosen === 'lifetime' \? lifetimeProductFor\(lifetimeDiscount\.eligible\) : APPLE_PLUS_PRODUCT_ID\)/);
  // The store and the session of a purchase: lib/benthic-plus-purchase.js, shared with « S’abonner » of the account sheet.
  assert.match(screen, /import \{ billing, settlePurchase, storeNameHere, subscriptionsOpenHere \} from '..\/lib\/benthic-plus-purchase.js'/);
  assert.match(read('lib/benthic-plus-purchase.js'), /const store = storeName \? BenthicCore : undefined;/);
  const pkg = JSON.parse(readFileSync(new URL('../../app/package.json', import.meta.url), 'utf8'));
  assert.ok(!Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).some((d) => /billing|purchase|google-auth|apple|iap/i.test(d)));
});

test('« Continuer sans compte » and « Continuer sans abonnement » create nothing', () => {
  const steps = read('components/FirstLaunchSteps.svelte');
  const fn = steps.slice(steps.indexOf('function withoutAccount()'));
  // Outside the menu entry (the free account sheet) it goes back to the first step, as before.
  assert.match(fn.slice(0, 300), /goBackTo\('start'\)/);
  const screen = read('components/FirstLaunchBenthicPlus.svelte');
  // The connection screen, the offer and « Tout ce qui est inclus » each have one, and the header's back arrow (task 498) also leaves without creating anything.
  // The offer's one also forgets the session a sign-in left for the purchase. Task 2026-12-22-648: the phone's offer has its own
  // block (the two cards), so the offer's « Continuer sans abonnement » is written twice (phone, desktop): five in all.
  assert.equal([...screen.matchAll(/onclick=\{(?:onwithout|\(\) => \{ rememberOfferSession\(null\); onwithout\(\); \})\}/g)].length, 5);
});

test('the development switch to « Bienvenue dans Benthic+ » exists in development builds only', () => {
  const screen = read('components/FirstLaunchBenthicPlus.svelte');
  assert.match(screen, /if \(!import\.meta\.env\?\.DEV \|\| step !== 'benthicPlusOffer'\) return;/);
  assert.equal([...screen.matchAll(/__benthicPlus/g)].length, 3);
});

test('the summary card lists dives, sites, gear and certifications', () => {
  assert.deepEqual(summaryRows({ dives: 312, sites: 48, gear: 14, certifications: 3 }).map((r) => r.key), ['dives', 'sites', 'gear', 'certifications']);
  // The dives branch holds no gear or certification yet: their rows wait until something is stored.
  assert.deepEqual(summaryRows({ dives: 312, sites: 48, gear: 0, certifications: 0, known: true }).map((r) => r.key), ['dives', 'sites']);
  // The desktop window downloads when it opens the logbook: no card.
  assert.deepEqual(summaryRows({ dives: 0, sites: 0, gear: 0, certifications: 0, known: false }), []);
});

test('no development address in the screens of the release edition', () => {
  for (const file of ['components/FirstLaunchBenthicPlus.svelte', 'components/FirstLaunchServerCreate.svelte', 'lib/server-logbook.js', 'lib/benthic-plus-billing.js']) {
    assert.doesNotMatch(read(file), /127\.0\.0\.1|10\.0\.2\.2|localhost/, file);
  }
});

// --- The texts ---------------------------------------------------------------------------------------------

test('every text of the new screens is in fr and en, and the price is the one of the task', () => {
  for (const lang of ['fr', 'en']) {
    const c = langs[lang];
    for (const base of ['nameHelp', 'safe', 'created', 'offlineHelp', 'interruptedHelp']) for (const s of ['', 'Phone', 'Iphone', 'Desktop']) assert.ok(`${base}${s}` in c.serverCreate, `${lang}: ${base}${s}`);
    for (const s of ['', 'Phone', 'Iphone', 'Desktop']) assert.ok(`lead${s}` in c.benthicPlus.ready, `${lang}: ready lead${s}`);
    for (const key of ['sendingName']) assert.equal(typeof c.serverCreate[key], 'object', `${lang}: ${key} is a plural`);
    assert.ok(c.serverSteps.backHome);
    assert.ok(!('title' in c.serverSteps), 'no « Serveur Benthic » overline text');
  }
  assert.equal(langs.fr.benthicPlus.offer.price, '12,99 $ US');
  assert.equal(langs.fr.benthicPlus.offer.per, 'par an');
  assert.equal(langs.fr.benthicPlus.offer.priceDetail, 'soit environ 1 $ par mois');
  assert.equal(langs.fr.benthicPlus.offer.cancelAnytime, 'Résiliable en tout temps');
  assert.equal(langs.fr.benthicPlus.offer.subscribe, 'S’abonner');
  assert.equal(langs.fr.benthicPlus.offer.without, 'Continuer sans abonnement');
  // « Aucun compte n’est créé. » left the offer (Christian, 9 December 2026).
  for (const lang of Object.keys(langs)) assert.equal(langs[lang].benthicPlus.offer.noAccount, undefined, lang);
  assert.equal(langs.fr.benthicPlus.welcome.title, 'Bienvenue dans Benthic+ !');
  assert.equal(langs.fr.serverSteps.backHome, 'Revenir à l’accueil');
});

test('the server screens no longer draw the « Serveur Benthic » overline, and the offline icon is centred', () => {
  const source = read('components/FirstLaunchServer.svelte');
  assert.doesNotMatch(source, /overline/);
  assert.match(source, /bc-first-launch-server--tile \{[^}]*align-self: center/s);
});

test('« Continuer avec Apple »: a fresh nonce, its SHA-256 to Apple, the token and the raw nonce to the server', async () => {
  const { createHash } = await import('node:crypto');
  /** @type {any[]} */
  const asked = [];
  const done = await signInWithApple(async (o) => {
    asked.push(o);
    return { action: 'done', identityToken: 'id.tok.en', authorizationCode: 'code-1', email: '', givenName: 'Ana', familyName: 'Lima' };
  });
  assert.equal(done.status, 'signedIn');
  if (done.status !== 'signedIn') return;
  assert.match(done.nonce ?? '', /^[0-9a-f]{64}$/);
  assert.equal(asked[0].nonceHash, createHash('sha256').update(done.nonce ?? '').digest('hex'));
  assert.deepEqual({ ...done, nonce: '' }, { status: 'signedIn', idToken: 'id.tok.en', nonce: '', authorizationCode: 'code-1', name: 'Ana Lima' });
  const again = await signInWithApple(async () => ({ action: 'cancelled' }));
  assert.deepEqual(again, { status: 'cancelled' });
  assert.deepEqual(await signInWithApple(async () => ({ action: 'failed', message: 'x' })), { status: 'failed' });
  assert.deepEqual(await signInWithApple(async () => { throw new Error('no window'); }), { status: 'failed' });
  // Two requests never share a nonce.
  const nonces = new Set();
  for (let i = 0; i < 3; i++) {
    const r = await signInWithApple(async () => ({ action: 'done', identityToken: 't', authorizationCode: '', email: '', givenName: '', familyName: '' }));
    if (r.status === 'signedIn') nonces.add(r.nonce);
  }
  assert.equal(nonces.size, 3);
  // The screen: Apple only through the bridge of provider-config.js (tests/app/provider-sign-in.test.mjs), a subscriber's session kept, the offer otherwise.
  const screen = read('components/FirstLaunchBenthicPlus.svelte');
  assert.match(screen, /signInWithApple\(appleBridge\(BenthicCore, platform, providerConfig\(\), serverUrl\(\)\), issueNonce\)/);
  const call = screen.indexOf('.signInApple(');
  const offer = screen.indexOf("afterSignIn(session.user, desktopApp) === 'offer'", call);
  const save = screen.indexOf('saveServerSession(session)', call);
  assert.ok(call > 0 && offer > call && save > offer, 'the offer is chosen before the session is saved');
  for (const lang of ['fr', 'en']) assert.ok(langs[lang].benthicPlus.providerFailed, `${lang}: providerFailed`);
});

// 7 December 2026: the bar of 1 December followed the core's score (« 80 sur 80 », not a count of dives) and then stood
// still while a 1300-dive logbook was written and read. The download now follows the objects received, the copy on the
// device has its own indeterminate bar (lib/server-download-progress.js), and every step is done before the next screen.
test('the logbook download follows the objects received, the copy runs after it, and every step is done before the next screen', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../../app/src/components/FirstLaunchServer.svelte', import.meta.url), 'utf8');
  assert.match(source, /<LinearWavyProgress value=\{d\.progress\.received\}/);
  assert.match(source, /<LinearWavyProgress indeterminate /);
  assert.match(source, /d\.progress = downloadFinished\(\);\s*\n\s*await new Promise\(\(resolve\) => setTimeout\(resolve, 300\)\);[\s\S]*?Object\.assign\(flow\.plus\.counts, opened\.counts\);/);
});

// 10 December 2026: on the Android tablet, sending the logbook after the sign-in to Benthic+ drew a flat bar; Android draws
// the Material 3 Expressive wavy indicator (docs/system-design.md, « Wavy progress »), iOS and the desktop keep the flat one.
test('the logbook upload draws the wavy indicator on Android, still when it stopped', () => {
  const screen = read('components/FirstLaunchServerCreate.svelte');
  assert.match(screen, /const wavy = !ios && !desktopApp;/);
  assert.match(screen, /step === 'createSend'[\s\S]*\{#if wavy\}[\s\S]*<LinearWavyProgress value=\{ratio\} indeterminate=\{ratio <= 0\} label=\{t\('serverCreate\.sendingTitle'\)\} \/>[\s\S]*bc-server-create--bar-fill/);
  assert.match(screen, /step === 'createInterrupted'[\s\S]*\{#if wavy\}[\s\S]*<LinearWavyProgress value=\{ratio\} paused /);
  assert.match(read('components/LinearWavyProgress.svelte'), /if \(\(r \|\| paused\) && !indeterminate\) return;/);
});

test('« Réessayer » keeps what it repeats in the flow, since each step mounts the screen anew', () => {
  assert.match(read('components/FirstLaunchSteps.svelte'), /\{#key step\}/);
  const screen = read('components/FirstLaunchServerCreate.svelte');
  assert.doesNotMatch(screen, /^\s*let retry\b/m);
  assert.match(screen, /c\.retry = \(\) => goReplace\('createSend'\)/);
  assert.match(screen, /const action = c\.retry;/);
});

test('« Importer un carnet » has no question under its title and no row for the previous version (9 December 2026)', () => {
  const steps = read('components/FirstLaunchSteps.svelte');
  assert.doesNotMatch(steps, /importQuestion|alphaTitle|alphaFound|alpha-logbook/);
  for (const l of ['fr', 'en']) assert.equal(langs[l].welcomeSteps.importQuestion, undefined);
});
