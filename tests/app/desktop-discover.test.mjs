// « Découvrir Benthic+ » in the desktop app (tasks 2026-12-04-493 and 494; mock-ups docs/mockups/bureau-decouvrir-btplus*.dc.html):
// every « Découvrir Benthic+ » of the window with no logbook opens it, « Retour » comes back, Windows and Linux send the diver to
// their phone or tablet, macOS to the App Store, and the texts are the task's (« Benthic Desktop » in English too). The screens need
// Framework7 and Electron: their markup is read from the source, the step machine runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { forward, back } from '../../app/src/lib/first-launch-steps.js';
import { BENTHIC_PLUS_APP_STORE } from '../../app/src/lib/desktop-plan.js';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const langs = Object.fromEntries(['fr', 'en'].map((l) => [l, JSON.parse(read(`i18n/${l}.json`))]));

test('every « Découvrir Benthic+ » of the activation, the plan line, « Votre forfait » and the offline activation opens the page; « Retour » comes back', () => {
  const activation = read('components/DesktopActivation.svelte');
  // The plan line of a Benthic Desktop account, the activation (online and offline: one button) and « Votre forfait ».
  assert.equal(activation.match(/onclick=\{\(\) => go\('discover'\)\}>\{t\('desktopPlan\.activation\.discover'\)\}/g)?.length, 2);
  assert.match(activation, /<DesktopPlanSheet onclose=\{\(\) => \(sheet = false\)\} ondiscover=\{\(\) => \(\(sheet = false\), go\('discover'\), \(flow\.fromPlanSheet = true\)\)\} \/>/);
  // The step it opens, and « Retour » to the screen it came from.
  const stack = forward(['start'], 'discover');
  assert.deepEqual(stack, ['start', 'benthicPlusOffer']);
  assert.deepEqual(back(stack), ['start']);
  assert.deepEqual(forward(stack, 'signIn'), ['start', 'benthicPlusOffer', 'benthicPlusConnect']);
  const steps = read('components/FirstLaunchSteps.svelte');
  assert.match(steps, /const desktopOffer = \$derived\(desktopApp && step === 'benthicPlusOffer'\);/);
  assert.match(steps, /\|\| tabletOfferBack \|\| desktopOffer\}/);
  assert.match(steps, /\{:else if desktopOffer\}\s*<DesktopDiscoverPlus \/>/);
});

test('the page: the pill, the title on one line, four tiles, « Et aussi » in order, the price card; Windows and Linux or macOS', () => {
  const page = read('components/DesktopDiscoverPlus.svelte');
  assert.match(page, /<BenthicPlusChip label=\{t\(k\('pill'\)\)\} strong \/>/);
  assert.match(page, /\.bc-desktop-discover--title \{[^}]*font-size: 30px;[^}]*font-weight: 800;[^}]*white-space: nowrap;/);
  assert.match(page, /\['syncArrows', 'blue', 'sync'\],\s*\['backupShield', 'teal', 'backup'\],\s*\['cylinderTag', 'amber', 'gear'\],\s*\['certCard', 'violet', 'certifications'\]/);
  // Task 2026-12-06-527: « Voyages » after « Fiche d’urgence ».
  assert.match(page, /const MORE = \['kits', 'otherGear', 'emergency', 'trips', 'encrypted', 'media', 'garmin', 'gasAnalysis', 'gaugePhoto', 'sitesMap', 'buddySignature', 'desktopApp'\];/);
  // macOS: the App Store, with the « opens another app » mark; else the phone or tablet line in the card. Under the card, on
  // every platform (task 2026-12-08-563, macOS too since Christian's choice of 8 December 2026), the outlined sign-in button.
  assert.match(page, /\{#if desktopMac\}[\s\S]*?href=\{BENTHIC_PLUS_APP_STORE\}[\s\S]*?\{t\(k\('appStore'\)\)\}<ExternalMark size=\{18\} \/><\/a>\s*<\/div>\s*\{:else\}[\s\S]*?\{t\(k\('onDevice'\)\)\}<\/span>\s*<\/div>\s*\{\/if\}\s*<\/div>\s*\{#if !signedIn\}<button type="button" class="bc-desktop-discover--sign-in" onclick=\{\(\) => go\('signIn'\)\}>/);
  // Task 2026-12-08-563: « ✦ Benthic+ » above the price; no « Benthic Desktop inclus » pill in the card.
  assert.match(page, /<span class="bc-desktop-discover--plan">[\s\S]*?\{t\(k\('planName'\)\)\}\s*<\/span>\s*<span class="bc-desktop-discover--price-line">/);
  assert.doesNotMatch(page, /bureauIncluded/);
  assert.match(BENTHIC_PLUS_APP_STORE, /^https:\/\/apps\.apple\.com\/app\//);
  // No colour written in the component.
  assert.doesNotMatch(page, /#[0-9A-Fa-f]{3,8}\b|rgb\(/);
});

test('the texts, French and English: « Benthic Desktop » in both, never « Benthic Desktop »', () => {
  const fr = langs.fr.desktopPlan.discover;
  const en = langs.en.desktopPlan.discover;
  assert.equal(fr.pill, 'L’offre Benthic+');
  assert.equal(fr.title, 'Votre carnet, partout et en sécurité.');
  assert.equal(fr.lead, 'Tout Benthic, plus la synchro sur tous vos appareils.');
  assert.deepEqual([fr.sync, fr.backup, fr.gear, fr.certifications], ['Synchronisé', 'Sauvegardé', 'Équipement et entretiens', 'Brevets et documents']);
  // 5 December 2026 (Christian's decision on the comparison): « US » stays after the amount, as on the mobile offer.
  assert.equal(fr.price, '12,99 $ US');
  // Christian's decision of 9 December 2026: « $12.99 US » (12.99 since task 647), as the app writes it elsewhere (it was « USD » after task 563).
  assert.equal(en.price, '$12.99 US');
  assert.equal(fr.planName, 'Benthic+');
  assert.equal(en.planName, 'Benthic+');
  assert.equal(fr.bureauIncluded, undefined); // the « Benthic Desktop inclus » pill went away (task 2026-12-08-563)
  assert.equal(fr.onDevice, 'Abonnez-vous dans l’app Benthic sur votre téléphone ou votre tablette, depuis Compte.');
  assert.equal(fr.signIn, 'Déjà abonné ? Se connecter');
  assert.equal(fr.appStore, 'S’abonner dans l’App Store');
  assert.equal(en.pill, 'The Benthic+ offer');
  assert.equal(en.title, 'Your logbook, everywhere and safe.');
  assert.deepEqual(Object.keys(en), Object.keys(fr));
  for (const text of [...Object.values(fr), ...Object.values(en)]) assert.doesNotMatch(text, /Benthic Desktop/);
});

test('« Retour » and Escape show « Votre forfait » again when the page came from it; the sign-in is hidden for a signed-in account', () => {
  const steps = read('components/FirstLaunchSteps.svelte');
  const activation = read('components/DesktopActivation.svelte');
  const page = read('components/DesktopDiscoverPlus.svelte');
  // The sheet sets the flag, « Retour » turns it into « reopen », the plan line opens the sheet when it is shown again.
  assert.match(steps, /if \(desktopOffer && flow\.fromPlanSheet && flow\.stack\.length === 2\) flow\.reopenPlanSheet = true;/);
  assert.match(activation, /let sheet = \$state\(flow\.reopenPlanSheet\);\s*flow\.reopenPlanSheet = false;\s*flow\.fromPlanSheet = false;/);
  // The system Back and Escape do what « Retour » does on this page.
  assert.match(steps, /action\.kind === 'without'\) desktopOffer \? back\(\) : withoutAccount\(\);/);
  assert.match(steps, /e\.key !== 'Escape'[^\n]*!desktopOffer[^\n]*\n\s*back\(\);/);
  // « Déjà abonné ? Se connecter », one button on every platform, is hidden for an account already signed in.
  assert.equal(page.match(/\{#if !signedIn\}/g)?.length, 1);
  assert.match(page, /const signedIn = \$derived\(access\.signedIn\);/);
});
