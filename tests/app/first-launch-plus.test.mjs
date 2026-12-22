// The new first step of the release edition (tasks 2026-11-17-263 and 264; mock-ups
// docs/mockups-release/*-premier-lancement-production*.dc.html): « Se connecter » with the Benthic+ chip, the device,
// the import, then two text buttons; choice buttons with 24 dp corners and 48 dp tiles with 16 dp corners everywhere,
// 24 sp titles on tablet and desktop, the logo with a thin ring and no shadow. The screens need Framework7 and a
// WebView: their markup and CSS are read from the source; the real sizes were measured in a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../app/src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const steps = read('components/FirstLaunchSteps.svelte');
const row = read('components/ReleaseChoiceRow.svelte');
const langs = Object.fromEntries(['fr', 'en'].map((l) => [l, JSON.parse(read(`i18n/${l}.json`))]));

test('the three choices come in the order of the mock-up, « Se connecter » first and filled', () => {
  const start = steps.slice(steps.indexOf("{:else if step === 'start'}"), steps.indexOf("step === 'new' || step === 'importNew'"));
  const order = ['welcomeSteps.signInTitle', 'welcomeSteps.localTitle', 'welcomeSteps.importTitle'].map((k) => start.indexOf(k));
  assert.ok(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2], String(order));
  assert.match(start, /<ReleaseChoiceRow main prominent plus /);
  assert.equal([...start.matchAll(/<ReleaseChoiceRow /g)].length, 3);
  assert.equal(langs.fr.welcomeSteps.signInTitle, 'Se connecter');
  assert.equal(langs.fr.welcomeSteps.signInHelp, 'Ou créer un compte.');
  assert.equal(langs.fr.welcomeSteps.localHelp, 'Gardé ici, même sans réseau.');
  assert.equal(langs.fr.welcomeSteps.importStartHelp, 'Un fichier de Benthic ou d’une autre app, ou divelogs.de.');
  assert.equal(langs.fr.welcomeSteps.discoverPlus, 'Découvrir Benthic+');
});

test('« Abonnement Benthic+ » on « Se connecter », « Version gratuite » heads the two other choices (task 2026-12-07-538)', () => {
  const start = steps.slice(steps.indexOf("{:else if step === 'start'}"), steps.indexOf("step === 'new' || step === 'importNew'"));
  assert.match(start, /<ReleaseChoiceRow main prominent plus plusLabel=\{t\('welcomeSteps\.signInChip'\)\}/);
  assert.match(row, /<BenthicPlusChip label=\{plusLabel\} \/>/);
  const heading = start.indexOf('<h2 class="bc-first-launch--free-heading"');
  assert.ok(heading > start.indexOf('welcomeSteps.signInTitle') && heading < start.indexOf('welcomeSteps.localTitle'), String(heading));
  assert.match(start, /class:bc-first-launch--free-heading-ios=\{iphone\}>\{t\('welcomeSteps\.freeHeading'\)\}<\/h2>/);
  assert.match(steps, /\.bc-first-launch--free-heading \{\s+margin: 8px 0 -4px 4px;\s+font-size: 14px;\s+line-height: 20px;\s+font-weight: 600;\s+color: var\(--bc-text-2\);/);
  assert.match(steps, /\.bc-first-launch--free-heading-ios \{\s+margin-left: 16px;/);
  assert.equal(langs.fr.welcomeSteps.signInChip, 'Abonnement Benthic+');
  assert.equal(langs.en.welcomeSteps.signInChip, 'Benthic+ subscription');
  assert.equal(langs.fr.welcomeSteps.freeHeading, 'Version gratuite');
  assert.equal(langs.en.welcomeSteps.freeHeading, 'Free version');
});

test('the two text buttons are centred, 40 dp high, 12 dp padding, 8 dp apart, 16 dp above and below', () => {
  const css = steps.slice(steps.indexOf(':global(.bc-first-launch--text-buttons) {'));
  assert.match(css, /(?::global\(\.bc-first-launch--text-buttons\)|\.bc-first-launch--text-buttons) \{[^}]*align-self: center;[^}]*gap: 8px;[^}]*margin: 16px 0;/);
  assert.match(css, /(?::global\(\.bc-first-launch--text-button\)|\.bc-first-launch--text-button) \{[^}]*height: 40px;[^}]*padding: 0 12px;/);
  assert.match(css, /cursor: pointer/);
  assert.match(css, /&:hover:not\(:disabled\)/);
  assert.match(steps, /onclick=\{\(\) => go\('discover'\)\}/);
  assert.match(steps, /onclick=\{\(\) => go\('signIn'\)\}/);
});

test('every choice button has 24 dp corners and a 48 dp tile with 16 dp corners', () => {
  assert.match(row, /\.bc-release-row \{[^}]*border-radius: 24px/);
  assert.match(row, /\.bc-release-row--tile \{[^}]*width: 48px;[^}]*height: 48px;[^}]*border-radius: 16px/);
  assert.doesNotMatch(row, /border-radius: (20|14)px/);
});

test('tablet and desktop: 24 sp titles on 30, « Se connecter » larger (20 dp, 28 dp corners, 56 dp tile, 16 sp line)', () => {
  const at = row.indexOf('@media (min-width: 768px)');
  assert.ok(at > 0);
  const css = row.slice(at);
  assert.match(css, /\.bc-release-row--title \{\s+font-size: 24px;\s+line-height: 30px;/);
  assert.match(css, /\.bc-release-row--prominent \{\s+padding: 20px;\s+border-radius: 28px;/);
  assert.match(css, /width: 56px;\s+height: 56px;\s+border-radius: 18px/);
  assert.match(css, /\.bc-release-row--help \{\s+font-size: 16px;\s+line-height: 22px/);
  assert.match(row, /\.bc-release-row--title \{[^}]*font-weight: 600/);
});

test('the Benthic+ chip is a small component with tokens only', () => {
  const chip = read('components/BenthicPlusChip.svelte');
  assert.match(chip, /class="bc-plus-chip"/);
  assert.match(chip, /height: 24px;[^}]*padding: 0 10px 0 8px;[^}]*border-radius: 12px/);
  assert.match(chip, /var\(--bc-plus-chip\)/);
  assert.doesNotMatch(chip.slice(chip.indexOf('<style>')), /#[0-9A-Fa-f]{3,6}\b|rgb\(/);
  assert.match(read('theme.css'), /--bc-plus-chip: rgb\(255 255 255 \/ 0\.22\)/);
});

test('the logo on the band has a 1 dp ring at 30 % white and no shadow', () => {
  const page = read('components/BrandLockup.svelte');
  assert.match(page, /border: 1px solid var\(--bc-release-logo-ring\)/);
  assert.match(read('theme.css'), /--bc-release-logo-ring: rgb\(255 255 255 \/ 0\.3\)/);
  assert.doesNotMatch(page, /drop-shadow|box-shadow: 0 [1-9]/);
});

test('the name steps end with « Créer le carnet » and « Importer le carnet »', () => {
  assert.match(steps, /\{t\('welcomeSteps\.importLogbook'\)\}/);
  assert.match(steps, /\{t\('welcomeSteps\.createLogbook'\)\}/);
  assert.equal(langs.fr.welcomeSteps.importLogbook, 'Importer le carnet');
  assert.equal(langs.fr.welcomeSteps.createLogbook, 'Créer le carnet');
});

// Task 2026-11-19-309, point 4: the tile no longer names the battery (task 308 dropped it) but the vest, the piece that does need a yearly check.
test('the offer has full-width « Service reminders » and « Trips » tiles under the four tiles, in their colours', async () => {
  const { WIDE_BENEFITS } = await import('../../app/src/lib/benthic-plus.js');
  const plus = read('components/FirstLaunchBenthicPlus.svelte');
  const css = read('theme.css');
  const offer = plus.slice(plus.indexOf("{:else if step === 'benthicPlusOffer'}"), plus.indexOf("{:else if step === 'benthicPlusReady'}"));
  // The full-width cards come after the four tiles and before the price; « Voyages » after « Rappels d’entretien » (task 2026-12-06-527).
  assert.ok(offer.indexOf('bc-plus--cards') < offer.indexOf('{#each WIDE_BENEFITS as b'));
  assert.ok(offer.indexOf('{#each WIDE_BENEFITS as b') < offer.indexOf('priceBlock'));
  assert.match(offer, /class="bc-plus--card bc-plus--card-\{b\.tone\} bc-plus--card-wide"/);
  assert.match(offer, /<div class="bc-plus--wide-cards">\s*\{#each WIDE_BENEFITS as b/);
  // A phone: the price, then « S’abonner ». A tablet and an iPad (task 2026-12-07-533, android-tablette-btplus-offre-paysage): the
  // subscription block shared with « Tout ce qui est inclus », the cards 12 × 16 dp with the icon beside their lines.
  // Task 2026-12-22-648 (android-btplus-offre, tablette-btplus-offre): a phone and a tablet show the two offers, « Par an » and « À vie »,
  // then one button whose label follows the card; the desktop keeps the price, then « S’abonner ».
  assert.match(offer, /\{:else\}\s*\{@render priceBlock\(\)\}\s*<button type="button" class="bc-plus--primary" onclick=\{\(\) => subscribe\(\)\}>/);
  assert.match(offer, /\{:else if phoneOffer\}[\s\S]*?<BenthicPlusPlans bind:plan current=\{subscriberMode\} discount=\{lifetimeDiscount\.eligible\} \/>\s*<button type="button" class="bc-plus--primary bc-plus--primary-plans" disabled=\{isCurrentPlan\} onclick=\{\(\) => subscribe\(plan\)\}>\{buyLabel\}<\/button>/);
  assert.match(offer, /\{#if tablet\}[\s\S]*?<BenthicPlusSubscribe price=\{offerPrice\} onsubscribe=\{subscribe\} onsignin=\{signInLink\} onwithout=\{withoutSubscribing\} onrestore=\{ios \? restore : null\} plans current=\{subscriberMode\} discount=\{lifetimeDiscount\.eligible\} \/>/);
  assert.match(plus, /\.bc-plus--screen\.bc-plus--screen-tablet \{\s*gap: 0;\s*padding-bottom: 0;/);
  assert.match(plus, /\.bc-plus--card \{\s*flex-direction: row;\s*align-items: center;\s*gap: 16px;\s*padding: 12px 16px;/);
  // The phone and the tablet draw a bell (tasks 498, 533), the desktop keeps the wrench.
  assert.match(offer, /name=\{drawnIcons \? b\.phoneIcon : b\.icon\}/);
  assert.match(plus, /const drawnIcons = \$derived\(!desktopApp\);/);
  assert.deepEqual(WIDE_BENEFITS.map((b) => [b.key, b.tone, b.icon, b.phoneIcon]), [['maintenance', 'maintenance', 'wrench', 'offerBell'], ['trips', 'teal', 'foldedMap', 'foldedMap']]);
  assert.match(plus, /\.bc-plus--card-teal \{\s*background: var\(--bc-plus-teal\);\s*--bc-plus-tone: var\(--bc-plus-teal-icon\);/);
  assert.match(css, /--bc-plus-teal: #DDEEF0;\s*--bc-plus-teal-icon: #0F5F6B;/);
  assert.equal(langs.fr.benthicPlus.offer.trips, 'Voyages');
  assert.equal(langs.fr.benthicPlus.offer.tripsText, 'Photos, souvenirs et documents de chaque voyage.');
  assert.equal(langs.en.benthicPlus.offer.trips, 'Trips');
  assert.equal(langs.en.benthicPlus.offer.tripsText, 'Photos, memories and documents for each trip.');
  // Task 2026-12-06-518: the tile « Brevets et documents ».
  assert.equal(langs.fr.benthicPlus.offer.certifications, 'Brevets et documents');
  assert.equal(langs.fr.benthicPlus.offer.certificationsText, 'Vos cartes et documents, toujours sur vous.');
  assert.match(plus, /\.bc-plus--card-maintenance \{\s*background: var\(--bc-maintenance\);/);
  assert.equal(langs.fr.benthicPlus.offer.maintenance, 'Rappels d’entretien');
  assert.equal(langs.fr.benthicPlus.offer.maintenanceText, 'Détendeur, bouteille, veste : prévenu 30 jours avant l’échéance.');
  assert.equal(langs.en.benthicPlus.offer.maintenance, 'Service reminders');
  assert.equal(langs.en.benthicPlus.offer.maintenanceText, 'Regulator, cylinder, vest: notified 30 days before they are due.');
  // Light, then dark.
  assert.match(css, /--bc-maintenance: #F6E3E0;\s*--bc-maintenance-icon: #8A2A1F;/);
  assert.match(css, /--bc-maintenance: #4A2723;\s*--bc-maintenance-icon: #F0A59B;/);
});

// --- « Tout ce qui est inclus » (task 2026-11-19-295) ---------------------------------------------------------------

test('the offer opens « Tout ce qui est inclus », which goes back to the offer and keeps the system Back working', async () => {
  const { forward, back, systemBack, hasBack } = await import('../../app/src/lib/first-launch-steps.js');
  assert.deepEqual(forward(['start', 'benthicPlusOffer'], 'all'), ['start', 'benthicPlusOffer', 'benthicPlusAll']);
  assert.deepEqual(back(['start', 'benthicPlusOffer', 'benthicPlusAll']), ['start', 'benthicPlusOffer']);
  assert.equal(hasBack('benthicPlusAll'), true);
  assert.equal(systemBack(['start', 'benthicPlusOffer', 'benthicPlusAll'], false).kind, 'back');
  assert.equal(systemBack(['start', 'benthicPlusOffer', 'benthicPlusAll'], true).kind, 'back', 'from the account sheet too: the offer comes back first');
  assert.equal(systemBack(['start', 'benthicPlusOffer'], true).kind, 'leave', 'the offer still returns to the account sheet');
});

test('the list shows only the features that are built, in the four groups of the mock-up', async () => {
  const { INCLUDED, includedGroups } = await import('../../app/src/lib/benthic-plus.js');
  assert.deepEqual(INCLUDED.map((g) => g.key), ['carnet', 'profile', 'sites', 'friends']);
  const shown = includedGroups();
  assert.ok(shown.every((g) => g.rows.length > 0 && g.rows.every((r) => r.built)));
  // Task 2026-12-06-518: the dive signatures (tasks 382 to 387) are built, so « Avec vos buddies » shows, with that row alone.
  assert.deepEqual(shown.find((g) => g.key === 'friends')?.rows.map((r) => r.key), ['verified']);
  for (const lang of ['fr', 'en']) {
    const all = langs[lang].benthicPlus.all;
    for (const g of INCLUDED) {
      assert.ok(all[g.key], `${lang}: group ${g.key}`);
      for (const r of g.rows) assert.ok(all[r.key] && all[`${r.key}Text`], `${lang}: row ${r.key}`);
    }
    for (const key of ['title', 'subtitle', 'syncTextPhone', 'syncTextIphone', 'syncTextDesktop']) assert.ok(all[key], `${lang}: ${key}`);
  }
  assert.equal(langs.fr.benthicPlus.all.subtitle, 'Tout ce qui est inclus dans l’offre Benthic+.');
  // The names of the website's comparison page (task 2026-12-03-488): the watch import after « Photos et vidéos », with
  // Apple Santé on iPhone and iPad only; no « Compagnons » and no « Cartes hors ligne ».
  const { includedTitleKey } = await import('../../app/src/lib/benthic-plus.js');
  const carnet = INCLUDED.find((g) => g.key === 'carnet').rows.map((r) => r.key);
  assert.equal(carnet.indexOf('watchImport'), carnet.indexOf('media') + 1);
  // Media sync is built (task 2026-11-23-359): « Photos et vidéos » shows. « Analyses de gaz » shows too: the mix of each
  // cylinder is recorded with the dive (Christian's decision of 7 December 2026).
  assert.ok(shown.find((g) => g.key === 'carnet').rows.some((r) => r.key === 'media'));
  assert.ok(shown.find((g) => g.key === 'profile').rows.some((r) => r.key === 'gasAnalysis'));
  assert.ok(INCLUDED.every((g) => g.rows.every((r) => r.built)), 'every row of the list is built now');
  assert.equal(langs.fr.benthicPlus.all.mediaText, 'Elles suivent vos plongées sur tous vos appareils, jusqu’à 10 Go.');
  const fr = langs.fr.benthicPlus.all;
  assert.equal(fr[includedTitleKey('watchImport', true)], 'Importation d’Apple Santé et de Garmin Connect');
  assert.equal(fr[includedTitleKey('watchImport', false)], 'Importation de Garmin Connect');
  assert.equal(fr.watchImportText, 'Les plongées de votre montre, ajoutées à votre carnet.');
  // Task 2026-12-06-518 (TODO #314): the names decided on « Découvrir Benthic+ ».
  assert.equal(fr.info, 'Fiche d’urgence');
  assert.equal(fr.gear, 'Inventaire de l’équipement et entretiens');
  assert.equal(fr.gearText, 'Vos bouteilles, ordinateurs et détendeurs à vous.');
  assert.equal(fr.certifications, 'Brevets et documents');
  assert.equal(fr.friends, 'Avec vos buddies');
  assert.equal(fr.gaugePhoto, 'Lecture du manomètre par photo');
  assert.equal(fr.divers, 'Carte mondiale des sites de plongée');
  assert.equal(fr.diversText, 'Y compris les sites notés par les autres plongeurs.');
  assert.equal(fr.verified, 'Signature par un buddy de plongée');
  assert.equal(fr.verifiedText, 'Un buddy ou un moniteur signe votre plongée, vérifiable plus tard.');
  const en = langs.en.benthicPlus.all;
  assert.deepEqual([en.verified, en.friends, en.certifications, en.info, en.encrypted, en.kits, en.otherGear, en.trips],
    ['Signed by a dive buddy', 'With your buddies', 'Certifications and documents', 'Emergency card', 'End-to-end encrypted information', 'Equipment kits', 'Undergarment and other equipment', 'Trips']);
  // The new rows, where the mock-ups put them (android-btplus-complet, ios-btplus-complet): « Informations chiffrées de bout en bout »
  // after « Sauvegardé », the kits and « Sous-vêtement et autre équipement » after the inventory, « Voyages » (task 527) after the
  // emergency card; « Profil public » is gone (never built).
  assert.deepEqual(carnet.slice(0, 3), ['sync', 'backup', 'encrypted']);
  const profile = INCLUDED.find((g) => g.key === 'profile').rows.map((r) => r.key);
  assert.deepEqual(profile, ['gear', 'kits', 'otherGear', 'maintenance', 'certifications', 'info', 'trips', 'gasAnalysis', 'gaugePhoto']);
  assert.equal(INCLUDED.find((g) => g.key === 'profile').rows.find((r) => r.key === 'trips').tone, 'teal');
  assert.equal(fr.encryptedText, 'Brevets, documents et fiche d’urgence chiffrés : personne d’autre ne peut les lire.');
  assert.equal(fr.kitsText, 'Votre équipement regroupé par type de plongée, ajouté en un geste.');
  assert.equal(fr.otherGearText, 'Ce que vous portiez à chaque plongée, noté avec elle.');
  assert.equal(fr.trips, 'Voyages');
  assert.equal(fr.tripsText, 'Chaque voyage avec sa couverture, ses souvenirs, ses documents et ses numéros d’urgence sur place.');
  for (const lang of ['fr', 'en']) {
    assert.equal(langs[lang].benthicPlus.all.publicProfile, undefined);
    assert.equal(langs[lang].benthicPlus.all.publicProfileText, undefined);
  }
  assert.equal(includedTitleKey('gear', true), 'gear');
  const keys = INCLUDED.flatMap((g) => g.rows.map((r) => r.key));
  assert.ok(!keys.includes('buddies') && !keys.some((k) => /offline/i.test(k)));
  assert.deepEqual(INCLUDED.find((g) => g.key === 'friends').rows.map((r) => r.key), ['verified']);
  assert.equal(langs.fr.benthicPlus.offer.pill, 'L’offre Benthic+');
  assert.equal(langs.fr.benthicPlus.offer.lead, 'Votre carnet à l’abri, sur tous vos appareils.');
  assert.equal(langs.fr.benthicPlus.offer.seeAll, 'Voir tout ce qui est inclus');
});

test('the offer has the new price block, the « see all » link and 48 dp buttons', () => {
  const plus = read('components/FirstLaunchBenthicPlus.svelte');
  const offer = plus.slice(plus.indexOf("{:else if step === 'benthicPlusOffer'}"), plus.indexOf("{:else if step === 'benthicPlusAll'}"));
  assert.ok(offer.indexOf('WIDE_BENEFITS') < offer.indexOf('bc-plus--see-all'));
  assert.ok(offer.indexOf('bc-plus--see-all') < offer.indexOf('priceBlock'));
  assert.match(plus, /.bc-plus--see-all {[^}]*height: 48px;/s);
  assert.match(plus, /.bc-plus--text-centre {[^}]*height: 48px;/s);
  assert.match(plus, /.bc-plus--price {[^}]*align-items: center;/s, 'plain centred text, not a card');
  assert.doesNotMatch(plus.slice(plus.indexOf('.bc-plus--price {'), plus.indexOf('.bc-plus--price-label')), /background/);
  assert.match(plus, /.bc-plus-all--footer {[^}]*position: sticky;[^}]*bottom: 0;/s);
  // The iPad's narrow list column stacks the price and « S’abonner » rather than cutting the button.
  assert.match(plus, /container: bc-plus-all \/ inline-size;/);
  assert.match(plus, /@container bc-plus-all \(max-width: 439\.98px\) \{\s*display: flex;/);
});

test('« Tout ce qui est inclus »: « Continuer sans abonnement » under « S’abonner », « Toujours gratuit » where the boards draw it, no gap before the price', () => {
  const plus = read('components/FirstLaunchBenthicPlus.svelte');
  const all = plus.slice(plus.indexOf("{:else if step === 'benthicPlusAll'}"), plus.indexOf("{:else if step === 'benthicPlusReady'}"));
  // A phone: the sticky footer, without the note in it.
  const phone = all.slice(all.indexOf('{#if !tablet && !ownerMode}\n      <div class="bc-plus-all--footer">'));
  assert.doesNotMatch(phone, /alwaysFree|bc-plus-all--free/);
  // « Toujours gratuit » closes the list on the tablets, the iPad and the iPhone (Christian's decision of 7 December 2026, task
  // 2026-12-07-533: ios-btplus-complet draws it), not on the Android phone, whose board android-btplus-complet does not.
  assert.match(all, /\{#if tablet \|\| kind === 'iphone'\}\s*<!--[^>]*-->\s*<p class="bc-plus-all--free">\{t\('benthicPlus\.all\.alwaysFree'\)\}<\/p>\s*\{\/if\}/);
  assert.ok(phone.indexOf("t('benthicPlus.offer.subscribe')") < phone.indexOf('bc-plus-all--without'));
  assert.match(all, /class="bc-plus-all--without" onclick=\{onwithout\}>\{t\('benthicPlus.offer.without'\)\}/);
  assert.equal(langs.fr.benthicPlus.offer.without, 'Continuer sans abonnement');
  assert.equal(langs.fr.benthicPlus.all.free, undefined);
  assert.equal(langs.en.benthicPlus.all.free, undefined);
  // A tablet and an iPad (task 2026-12-07-533, android-tablette-btplus-complet-paysage): the whole column scrolls to « Toujours
  // gratuit » and the offer's subscription block, the same component; no sticky footer.
  // A lifetime owner's « Ce qui est inclus » (task 2026-12-22-648) has nothing to buy: no subscription block, no footer.
  assert.match(all, /\{#if tablet && !ownerMode\}\s*<!--[^>]*-->\s*<div class="bc-plus-all--subscribe">\s*<BenthicPlusSubscribe /);
  assert.equal(langs.fr.benthicPlus.all.alwaysFree, 'Toujours gratuit, sans abonnement : le téléchargement des ordinateurs de plongée, le planificateur, les outils de gaz, les statistiques et l’exportation du carnet.');
  assert.ok(langs.en.benthicPlus.all.alwaysFree);
  assert.match(plus, /\.bc-plus-all--subscribe \{\s*box-sizing: border-box;\s*width: 100%;\s*max-width: 520px;\s*margin: 0 auto;\s*padding: 16px 0 40px;/);
  const block = read('components/BenthicPlusSubscribe.svelte');
  assert.match(block, /\.bc-plus-subscribe--primary \{\s*height: 56px;\s*margin-top: 8px;/);
  assert.match(block, /\.bc-plus-subscribe--already \{[^}]*min-height: 44px;/);
  assert.match(block, /\.bc-plus-subscribe--without \{[^}]*height: 44px;/);
  assert.match(plus, /.bc-plus-all--without {[^}]*height: 40px;[^}]*color: var\(--bc-release-link\);[^}]*font-size: 14px;[^}]*font-weight: 600;/s);
  const footer = plus.slice(plus.indexOf('.bc-plus-all--footer {'), plus.indexOf('.bc-plus-all--footer {') + 200);
  assert.match(footer, /margin-top: 16px;/);
  assert.doesNotMatch(footer, /margin-top: auto/);
});

test('a small tablet in landscape: tighter panel, column and rows, 48 dp text buttons, never on the desktop (to-do #32)', () => {
  const query = '@media (orientation: landscape) and (min-width: 768px) and (min-height: 500px) and (max-height: 699.98px) {';
  /** The block of the size, up to its closing brace at the same indent. @param {string} source */
  const block = (source) => {
    const text = source.replaceAll('\r\n', '\n');
    assert.equal(text.split(query).length, 2);
    const at = text.indexOf(query);
    return text.slice(at, text.indexOf('\n    }\n', at));
  };
  for (const source of [steps, row, read('pages/WelcomeStartRelease.svelte')]) {
    assert.match(block(source), /^[^{]*\{\s+:global\(html:not\(\.bc-desktop-app\)\) \{/);
  }
  assert.match(block(read('pages/WelcomeStartRelease.svelte')), /\.bc-welcome-release--panel \{\s+width: 45%;/);
  // The column ends above the help link's 48 dp row and the system bar.
  assert.match(block(steps), /padding: max\(var\(--f7-safe-area-top, 0px\), 24px\) 36px calc\(56px \+ var\(--f7-safe-area-bottom, 0px\)\);/);
  assert.match(block(steps), /\.bc-first-launch--text-button \{\s+height: 48px;/);
  assert.match(block(row), /\.bc-release-row--title \{\s+font-size: 20px;\s+line-height: 26px;/);
});
