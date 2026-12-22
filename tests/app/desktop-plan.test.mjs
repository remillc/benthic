// The desktop app's activation and plans (task 2026-12-03-483): which plan the server's answer holds, which screen the window
// with no logbook shows, how Benthic+ is renewed from this computer, what « Votre forfait » lists, the read-only band's
// buttons, the sign-in answer of a Benthic Desktop buyer (no logbook on the server) and the sample logbook's address. The pure
// rules run; the screens are read for the wiring the checks of the task name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STORE_SUBSCRIPTION_PAGES, activationView, manageUrl, planFeatures, planFromOverview, readOnlyActions, renewalOf } from '../../app/src/lib/desktop-plan.js';
import { overviewOf, sessionOf } from '../../app/src/lib/server-api.js';
import { SAMPLE_LOGBOOK, desktopSample, sampleSearch, signInAsked } from '../../app/src/lib/desktop-sample.js';
import { checkResult, remembered, KEYS } from '../../app/src/lib/desktop-access.js';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const langs = Object.fromEntries(['fr', 'en'].map((l) => [l, JSON.parse(read(`i18n/${l}.json`))]));

/** The plan of a server answer, read as the app reads it. */
const planOf = (r) => planFromOverview(overviewOf(r));

test('the plan: Benthic Desktop, Benthic+, both (Benthic+ wins), none', () => {
  const bureau = planOf({ benthicPlus: { active: false }, benthicDesktop: { purchased: true, purchasedOn: '2026-10-05' }, desktopAccess: { granted: true, source: 'benthic_desktop' } });
  assert.deepEqual(bureau, { plan: 'bureau', endsOn: '', store: '', dataDeletedOn: '' });
  const plus = planOf({ benthicPlus: { active: true, endsOn: '2027-12-03', storeName: 'apple' }, desktopAccess: { granted: true, source: 'benthic_plus' } });
  assert.deepEqual(plus, { plan: 'plus', endsOn: '2027-12-03', store: 'apple', dataDeletedOn: '' });
  const both = planOf({ benthicPlus: { active: true, endsOn: '2027-12-03' }, benthicDesktop: { purchased: true }, desktopAccess: { granted: true, source: 'benthic_desktop' } });
  assert.equal(both.plan, 'plus', 'the larger plan');
  // Ended Benthic+: no plan, the store and the day its data goes are kept to say how to renew and until when.
  const ended = planOf({ benthicPlus: { active: false, endedOn: '2026-11-20', storeName: 'google', dataDeletedOn: '2027-02-18' }, desktopAccess: { granted: false } });
  assert.deepEqual(ended, { plan: '', endsOn: '', store: 'google', dataDeletedOn: '2027-02-18' });
  // The subscription's store and renewal day when the Benthic+ block does not say.
  assert.deepEqual(planOf({ subscription: { subscribed: true, store: 'google', renewsOn: '2027-01-02' }, benthicPlus: { active: true }, desktopAccess: { granted: true, source: 'benthic_plus' } }),
    { plan: 'plus', endsOn: '2027-01-02', store: 'google', dataDeletedOn: '' });
  assert.equal(planOf({ benthicPlus: { active: true, storeName: 'stripe' }, desktopAccess: { granted: true } }).store, '', 'an unknown store is not trusted');
  assert.equal(planOf({}).plan, '');
});

test('the plan is remembered with the check, and forgotten by a « no »', () => {
  const keep = (right, now) => {
    const store = new Map(Object.entries(checkResult(right, now)));
    return remembered({ getItem: (k) => store.get(k) ?? null });
  };
  const m = keep({ granted: true, plan: 'plus', endsOn: '2027-12-03', store: 'apple', dataDeletedOn: '' }, 1);
  assert.deepEqual([m.plan, m.planEndsOn, m.store], ['plus', '2027-12-03', 'apple']);
  const no = keep({ granted: false, plan: '', endsOn: '', store: '', dataDeletedOn: '2027-02-18' }, 2);
  assert.deepEqual([no.plan, no.dataDeletedOn], ['', '2027-02-18']);
  // A « no » without a store keeps the store a former check remembered: the renewal line still names it.
  assert.equal(KEYS.planStore in checkResult({ granted: false, store: '' }, 3), false);
});

test('which screen the window with no logbook shows', () => {
  assert.equal(activationView({ signedIn: false, granted: null }), 'activation', 'nobody signed in: « Pour commencer »');
  assert.equal(activationView({ signedIn: false, granted: null, noPlanEmail: 'a@b.c' }), 'noPlan', 'an address with no account and no plan');
  assert.equal(activationView({ signedIn: true, granted: false }), 'noPlan', 'an ended Benthic+');
  assert.equal(activationView({ signedIn: true, granted: true }), 'plan');
  assert.equal(activationView({ signedIn: true, granted: null }), 'plan', 'signed in, not checked yet: the plan line, the check follows');
});

test('renewing Benthic+ from this computer: Google Play anywhere, the App Store on a Mac, else the phone or tablet', () => {
  assert.deepEqual(renewalOf({ store: 'google', mac: false }), { url: STORE_SUBSCRIPTION_PAGES.google, line: 'googlePlay' });
  assert.deepEqual(renewalOf({ store: 'google', mac: true }), { url: STORE_SUBSCRIPTION_PAGES.google, line: 'googlePlay' });
  assert.deepEqual(renewalOf({ store: 'apple', mac: true }), { url: STORE_SUBSCRIPTION_PAGES.apple, line: 'appStore' });
  assert.deepEqual(renewalOf({ store: 'apple', mac: false }), { url: '', line: 'device' });
  assert.deepEqual(renewalOf({ store: '', mac: true }), { url: '', line: 'device' });
  assert.equal(manageUrl({ store: 'apple', mac: false }), '');
  for (const url of Object.values(STORE_SUBSCRIPTION_PAGES)) assert.match(url, /^https:\/\//);
});

test('« Votre forfait » lists what the plan holds; the Mac says « ce Mac »', () => {
  assert.deepEqual(planFeatures('bureau', false), ['bureauApp', 'bureauLogbook', 'bureauFiles']);
  assert.deepEqual(planFeatures('bureau', true), ['bureauAppMac', 'bureauLogbook', 'bureauFiles']);
  assert.deepEqual(planFeatures('plus', false), ['plusDevices', 'plusSync', 'plusGear', 'plusNotifications']);
  assert.deepEqual(planFeatures('plus', true), ['plusDevicesMac', 'plusSync', 'plusGear', 'plusNotifications']);
  assert.deepEqual(planFeatures('', false), []);
  for (const lang of ['fr', 'en']) {
    for (const key of [...planFeatures('bureau', false), ...planFeatures('bureau', true), ...planFeatures('plus', false), ...planFeatures('plus', true)]) {
      assert.equal(typeof langs[lang].desktopPlan.sheet[key], 'string', `${lang} ${key}`);
    }
  }
  assert.match(langs.fr.desktopPlan.sheet.bureauAppMac, /ce Mac/);
});

test('the read-only band: export when there are dives, buy always, renew only on a Mac with the App Store', () => {
  assert.deepEqual(readOnlyActions({ hasDives: true, store: 'google', mac: false }), { buttons: ['export', 'buy'], renewOnDevice: true });
  assert.deepEqual(readOnlyActions({ hasDives: false, store: '', mac: false }), { buttons: ['buy'], renewOnDevice: true });
  assert.deepEqual(readOnlyActions({ hasDives: true, store: 'apple', mac: true }), { buttons: ['export', 'buy', 'renew'], renewOnDevice: false });
  assert.deepEqual(readOnlyActions({ hasDives: true, store: 'apple', mac: false }), { buttons: ['export', 'buy'], renewOnDevice: true });
});

test('a sign-in answer: a Benthic Desktop buyer has no logbook on the server, a subscriber without one is refused', () => {
  const base = { sessionToken: 'tok', user: { email: 'a@b.c' } };
  const bureau = sessionOf({ ...base, user: { ...base.user, subscribed: false, desktopAccess: true } });
  assert.deepEqual([bureau.repository, bureau.git], [{ url: '', branch: '' }, { username: '', token: '' }]);
  const plus = sessionOf({ ...base, repository: { url: 'https://git.example/r.git', branch: 'main' }, git: { username: 'u', token: 't' } });
  assert.equal(plus.repository.url, 'https://git.example/r.git');
  assert.throws(() => sessionOf({ ...base, repository: { url: 'https://git.example/r.git' } }), /UNREACHABLE/, 'a logbook without its token');
  assert.throws(() => sessionOf({ ...base, user: { subscribed: true } }), /UNREACHABLE/, 'a subscriber with no logbook');
  assert.throws(() => sessionOf({ user: {} }), /UNREACHABLE/, 'no session');
  // No plan at all: the answer is read, and the activation screen keeps nothing (lib/desktop-activation.js).
  assert.equal(sessionOf({ ...base, user: { subscribed: false } }).repository.url, '');
});

test('the sample logbook: its own address, and nothing else of it', () => {
  assert.equal(sampleSearch('', { sample: true }), '?sample=1');
  assert.equal(sampleSearch('?theme=dark', { sample: true }), '?theme=dark&sample=1', 'the other parameters stay');
  assert.equal(sampleSearch('?theme=dark&sample=1', { sample: false }), '?theme=dark');
  assert.equal(sampleSearch('?sample=1', { sample: false, signIn: true }), '?signIn=1');
  assert.equal(sampleSearch('?sample=1', { sample: false }), '');
  assert.deepEqual(SAMPLE_LOGBOOK, { id: 'sample', kind: 'sample', name: '', location: '' });
  // Node has no desktop bridge: never the sample, never the sign-in step.
  assert.equal(desktopSample, false);
  assert.equal(signInAsked, false);
  // The plugin reads the sample in a new folder and never reaches the cloud from it; the main process empties the folder.
  const plugin = readFileSync(new URL('../../plugins/benthic-core/desktop.js', import.meta.url), 'utf8');
  assert.match(plugin, /export const SAMPLE_LOGBOOK = /);
  assert.match(plugin, /'sample'/);
  const main = readFileSync(new URL('../../desktop/main.cjs', import.meta.url), 'utf8');
  assert.match(main, /fs\.rmSync\(path\.join\(app\.getPath\('userData'\), 'sample'\), \{ recursive: true, force: true \}\)/);
});

test('the screens: activation, no plan, plan line, account sheet, no account avatar in the sample', () => {
  const activation = read('components/DesktopActivation.svelte');
  for (const key of ['activation.signIn', 'activation.buy', 'activation.sample', 'activation.discover', 'activation.offlineTitle', 'noPlan.title', 'plan.included', 'plan.noLogbook']) {
    assert.match(activation, new RegExp(`desktopPlan\\.${key.replace('.', '\\.')}`), key);
  }
  // Offline: « Se connecter » and « Acheter Benthic Desktop » dimmed, the sample not.
  assert.match(activation, /icon="login"[^\n]*dimmed=\{offline\}/);
  // The purchase row is one snippet (the site), dimmed offline.
  assert.match(activation, /\{@render buyRow\(offline\)\}/);
  assert.equal((activation.match(/<ReleaseChoiceRow icon="cart"[^\n]*\{dimmed\}/g) ?? []).length, 1);
  assert.doesNotMatch(activation, /icon="sampleBook"[^\n]*dimmed/);
  const sheet = read('components/DesktopAccountSheet.svelte');
  assert.match(sheet, /desktopPlan\.account\.row/);
  assert.match(sheet, /<DesktopPlanSheet /);
  assert.match(sheet, /t\('desktopPlan\.account\.kept'\)/);
  assert.match(read('components/NavRail.svelte'), /desktopSample/);
  // The texts the task names.
  assert.equal(langs.fr.desktopPlan.noPlan.title, 'Aucun forfait actif');
  // The line of bureau-premier-lancement-production-importer-divelogs-progres: the old « vous choisirez ensuite » is gone.
  assert.equal(langs.fr.welcomeSteps.progressHelpDesktop, 'Gardez l’app ouverte jusqu’à la fin. Rien n’est ajouté avant la fin.');
  // Christian's decisions of 4 December 2026: « Pour commencer » shows the graph alone, the sign-in screen
  // (bureau-btplus-connexion) shows the two chips as its mock-up draws them, with « Nitrox 32 % » under « 54 min ».
  assert.match(read('components/ReleaseProfile.svelte'), /chips = !desktopApp/);
  assert.match(read('components/ReleaseProfile.svelte'), /\{#if chips\}\s*<div class="bc-release-profile--chip bc-release-profile--chip-depth">/);
  // « Découvrir Benthic+ » (bureau-decouvrir-btplus*, task 493) draws them too, and so does the activation screen
  // (bureau-premier-lancement-production: 32,4 m and 54 min, faded in after 1.2 s; Christian, 5 December 2026):
  // every screen but the transition screen of task 2026-12-12-589 (bureau-transition-carnet-unique: a still profile).
  assert.match(read('components/DesktopFirstLaunch.svelte'), /chips=\{!logbooks\.transitionPending \|\| !!accessMode\}/);
  // Task 2026-12-12-587: « Aucun forfait actif » has an account button and its menu; the address line and « Utiliser un autre
  // compte » are gone from the screen. The title is 20 dp above the choices, the note 30 dp under them (bureau-compte-sans-forfait*).
  assert.doesNotMatch(activation, /--who|--other|otherAccount/);
  assert.match(activation, /--no-plan-title \{\s*margin-bottom: 20px;/);
  assert.match(activation, /\.bc-desktop-activation--note \{\s*margin: 30px 0 0;/);
  const account = read('components/DesktopNoPlanAccount.svelte');
  for (const key of ['ended', 'otherAccount', 'accountNotice', 'title']) assert.match(account, new RegExp(`desktopPlan\\.noPlan\\.${key}'`), key);
  assert.match(account, /\{#if ended\}<span class="bc-no-plan-account--dot"/);
  assert.match(read('components/DesktopFirstLaunch.svelte'), /accessMode === 'noPlan' && flow\.stack\.length <= 1\}<DesktopNoPlanAccount \/>/);
  // The « Votre forfait » sheet opens 140 dp below the app's top on every system: the Mac's window has no title bar (task 2026-12-14-594; 104 before, under one).
  assert.match(read('components/DesktopPlanSheet.svelte'), /\.bc-desktop-plan-sheet\.bc-md3-dialog\) \{[^}]*padding-top: 140px;/);
  assert.doesNotMatch(read('components/DesktopPlanSheet.svelte'), /bc-desktop-plan-sheet--mac/);
  for (const lang of ['fr', 'en']) assert.equal(langs[lang].welcomeRelease.durationLabelDesktop, "Nitrox 32 %", lang);
});

// Task 2026-12-22-648: Benthic+ for life on the desktop: the plus plan with no end date, kept on the device.
test('Benthic+ for life: no end date, its own store, remembered on the device', () => {
  const overview = overviewOf({
    subscription: { subscribed: true, store: 'google', renewsOn: '2027-11-18' },
    benthicPlus: { active: true, storeName: 'google', lifetime: { store: 'apple', purchasedOn: '2026-12-22' } },
    desktopAccess: { granted: true, source: 'benthic_plus' },
  });
  assert.deepEqual(planFromOverview(overview), { plan: 'plus', endsOn: '', store: 'apple', dataDeletedOn: '', lifetime: true });
  const stored = checkResult({ granted: true, ...planFromOverview(overview) }, 1000);
  assert.equal(stored[KEYS.planLifetime], '1');
  assert.equal(remembered({ getItem: (k) => stored[k] ?? null }).planLifetime, true);
  // A yearly plan stores no lifetime mark.
  assert.equal(checkResult({ granted: true, plan: 'plus', endsOn: '2027-11-18' }, 1000)[KEYS.planLifetime], '');
});

// Task 2026-12-22-651: an account that owns Benthic Desktop gets Benthic+ for life at 30 % off; « Découvrir Benthic+ » says so.
test('Benthic+ for life at 30 % off: the server\'s lifetimeDesktopDiscount, kept on the device, read by « Découvrir Benthic+ »', () => {
  const overview = overviewOf({
    benthicDesktop: { purchased: true, purchasedOn: '2026-12-01', store: 'web' },
    desktopAccess: { granted: true, source: 'benthic_desktop' },
    lifetimeDesktopDiscount: true,
  });
  assert.equal(overview.lifetimeDesktopDiscount, true);
  assert.deepEqual(planFromOverview(overview), { lifetimeDiscount: true, plan: 'bureau', endsOn: '', store: '', dataDeletedOn: '' });
  const stored = checkResult({ granted: true, ...planFromOverview(overview) }, 1000);
  assert.equal(stored[KEYS.lifetimeDiscount], '1');
  assert.equal(remembered({ getItem: (k) => stored[k] ?? null }).lifetimeDiscount, true);
  // Another account: no mark, and a malformed field is dropped.
  assert.equal(checkResult({ granted: true, plan: 'plus', endsOn: '2027-11-18' }, 1000)[KEYS.lifetimeDiscount], '');
  assert.equal(overviewOf({ lifetimeDesktopDiscount: 'yes' }).lifetimeDesktopDiscount, undefined);
  const discover = readFileSync(new URL('../../app/src/components/DesktopDiscoverPlus.svelte', import.meta.url), 'utf8');
  assert.match(discover, /access\.signedIn && access\.lifetimeDiscount/);
  assert.match(discover, /discount \? 'priceDetailDiscount' : 'priceDetail'/);
  for (const lang of ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh']) {
    const j = JSON.parse(readFileSync(new URL(`../../app/src/i18n/${lang}.json`, import.meta.url), 'utf8'));
    assert.match(j.desktopPlan.discover.priceDetailDiscount, /34[.,]99/, lang);
    assert.match(j.benthicPlus.plans.lifetimeDesktopPrice, /34[.,]99/, lang);
    assert.match(j.benthicPlus.plans.lifetimeWasPrice, /49[.,]99/, lang);
    assert.match(j.benthicPlus.plans.lifetimeDesktopDiscount, /30\s?%.*Benthic Desktop|Benthic Desktop.*30\s?%/, lang);
  }
});
