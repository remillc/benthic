// SPDX-License-Identifier: GPL-2.0
// The right to the desktop app (tasks 2026-11-27-414 and 2026-12-03-483), run by tests/e2e/navigation.mjs (`--access-only`): the
// activation screen of a window with no logbook or no account (bureau-premier-lancement-production, offline, the sign-in), the
// plan line and « Votre forfait » (Benthic Desktop, Benthic+, the Mac's texts), « Aucun forfait actif », the sample logbook, the
// yellow band from day 25 (bureau-acces-avertissement), the read-only logbook (bureau-acces-lecture-seule, its macOS version):
// grey band with its actions, no + button, no editable field, « — » for an empty one, the core refusing a write; and the
// account sheet's plan row. The tabs are opened with `&access=1` (app/vite.e2e.config.js): the other flows keep a
// desktop that is not read only. With BC_SHOTS=<folder> a screenshot of each state is saved, for a visual check.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function desktopAccessFlows(h) {
  const { openTab, closeOtherTabs, sleep, expect, shot } = h;

  /** A desktop tab (1440x900) in the given state of the right. */
  async function open(access) {
    const tab = await openTab(1440, 900, false, false, true, { theme: 'md', access });
    await closeOtherTabs?.(tab.targetId);
    await tab.send('Page.bringToFront');
    await tab.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    return tab;
  }
  const waitFor = async (tab, check, ...args) => {
    for (let i = 0; i < 100; i++) {
      if (await tab.run(check, ...args).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  /** Text as read on screen, with the no-break spaces of the dates as plain spaces. */
  const plain = (v) => (typeof v === 'string' ? v.replace(/[  ]/g, ' ') : v);
  const text = (tab, selector) => tab.run((s) => document.querySelector(s)?.textContent?.replace(/\s+/g, ' ').trim() ?? '', selector);

  /** The rows of the activation screen: title, dimmed, link. */
  const rows = (tab) => tab.run(() => [...document.querySelectorAll('.bc-desktop-first-launch .bc-desktop-activation--rows .bc-release-row')].map((e) => ({
    title: e.querySelector('.bc-release-row--title')?.textContent?.trim(),
    dimmed: e.classList.contains('bc-release-row--dimmed'),
    href: e.getAttribute('href') ?? '',
  })));
  const title = (tab) => tab.run(() => document.querySelector('.bc-desktop-first-launch .bc-first-launch--title')?.textContent?.trim() ?? '');

  console.log('Desktop activation, no logbook and no account: « Pour commencer » (bureau-premier-lancement-production)');
  let tab = await open({ noLogbook: true, signedIn: false });
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-activation--rows'));
  await sleep(600);
  let r = await tab.run(() => ({
    discover: [...document.querySelectorAll('.bc-desktop-first-launch .bc-first-launch--text-button')].map((b) => b.textContent.trim()).join('|'),
    banner: !!document.querySelector('.bc-access-banner'),
    back: !!document.querySelector('.bc-first-launch--back'),
    offline: !!document.querySelector('.bc-desktop-activation--offline'),
  }));
  let list = await rows(tab);
  expect('activation: the title, three rows and « Découvrir Benthic+ », no band, no back', {
    title: 'Pour commencer', rows: 'Se connecter|Acheter Benthic Desktop|Essayer avec un carnet d’exemple', discover: 'Découvrir Benthic+', banner: false, back: false, offline: false,
  }, { title: await title(tab), rows: list.map((x) => x.title).join('|'), ...r });
  expect('activation: « Acheter Benthic Desktop » opens the site (https)', { https: true }, { https: /^https:\/\//.test(list[1]?.href ?? '') });
  if (process.env.BC_SHOTS) await shot(tab, 'access-1-activation');

  // Offline (bureau-activation-hors-ligne): the notice, « Se connecter » and « Acheter » dimmed, the sample not.
  await tab.run(async () => { (await import('/src/lib/online.svelte.js')).connection.online = false; });
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-activation--offline'));
  await sleep(300);
  list = await rows(tab);
  expect('activation offline: the notice, the first two rows dimmed, the sample open', {
    notice: 'Pas de connexion à Internet', dimmed: 'true|true|false', link: false,
  }, {
    notice: await tab.run(() => document.querySelector('.bc-desktop-activation--offline-title')?.textContent?.trim()),
    dimmed: list.map((x) => String(x.dimmed)).join('|'),
    link: !!list[1]?.href,
  });
  if (process.env.BC_SHOTS) await shot(tab, 'access-1b-activation-hors-ligne');
  await tab.run(async () => { (await import('/src/lib/online.svelte.js')).connection.online = true; });
  await sleep(300);

  // « Se connecter »: the sign-in step, with the sample as the last way out (bureau-btplus-connexion).
  await tab.run(() => document.querySelector('.bc-desktop-activation--rows .bc-release-row')?.click());
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-first-launch .bc-plus--provider'));
  await sleep(500);
  r = await tab.run(() => ({
    links: [...document.querySelectorAll('.bc-desktop-first-launch .bc-plus--text-link')].map((b) => b.textContent.trim()),
    back: !!document.querySelector('.bc-first-launch--back'),
  }));
  expect('activation: « Se connecter » opens the sign-in, with a way back and the sample', { sample: true, back: true }, { sample: r.links.includes('Essayer avec un carnet d’exemple'), back: r.back });
  if (process.env.BC_SHOTS) await shot(tab, 'access-1c-connexion');
  tab.ws.close();

  console.log('Desktop activation, nobody signed in and a logbook in the window: the activation screen covers it');
  tab = await open({ signedIn: false });
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-activation--rows'));
  expect('activation: a shared installer does not open the diver’s own logbook', { screen: true, title: 'Pour commencer' },
    { screen: await tab.run(() => !!document.querySelector('.bc-desktop-first-launch')), title: await title(tab) });
  tab.ws.close();

  console.log('Desktop activation, Benthic Desktop with no logbook yet (bureau-apres-connexion)');
  tab = await open({ noLogbook: true, signedIn: true, granted: true, daysAgo: 0, plan: 'bureau' });
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-activation--plan'));
  await sleep(500);
  list = await rows(tab);
  r = await tab.run(() => ({
    pill: document.querySelector('.bc-desktop-activation--plan .bc-plan-pill')?.textContent?.trim(),
    kind: document.querySelector('.bc-desktop-activation--plan-kind > span:last-child')?.textContent?.trim(),
    line: document.querySelector('.bc-desktop-activation--plan-line')?.textContent?.trim(),
  }));
  expect('plan Bureau: the plan line, then create or import', {
    title: 'Pour commencer', pill: 'Benthic Desktop', kind: 'Achat unique', line: 'Votre carnet, enregistré où vous voulez : sur votre ordinateur, dans un dépôt git ou sur un serveur WebDAV.', rows: 'Nouveau carnet|Ouvrir un carnet',
  }, { title: await title(tab), ...r, rows: list.map((x) => x.title).join('|') });
  if (process.env.BC_SHOTS) await shot(tab, 'access-7-forfait-bureau');
  await tab.run(() => document.querySelector('.bc-desktop-activation--plan .bc-desktop-activation--link')?.click());
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-plan-sheet li'));
  await sleep(400);
  r = await tab.run(() => ({
    sheetTitle: document.querySelector('.bc-desktop-plan-sheet h2')?.textContent?.trim(),
    items: [...document.querySelectorAll('.bc-desktop-plan-sheet li')].map((e) => e.textContent.trim()).join('|'),
  }));
  expect('plan Bureau: « Ce qui est inclus » opens « Votre forfait »', {
    sheetTitle: 'Votre forfait', items: 'L’app Benthic sur cet ordinateur|Votre carnet, enregistré où vous voulez : sur votre ordinateur, dans un dépôt git ou sur un serveur WebDAV|Exportation et importation de carnets',
  }, r);
  if (process.env.BC_SHOTS) await shot(tab, 'access-8-votre-forfait-bureau');
  tab.ws.close();

  console.log('Desktop activation, Benthic Desktop on a Mac: « ce Mac »');
  tab = await openTab(1440, 900, false, false, true, { theme: 'md', platform: 'darwin', access: { noLogbook: true, signedIn: true, granted: true, daysAgo: 0, plan: 'bureau' } });
  await closeOtherTabs?.(tab.targetId);
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-activation--plan'));
  await sleep(500);
  list = await rows(tab);
  expect('plan Bureau on a Mac: the texts say « ce Mac »', { line: 'Votre carnet, enregistré où vous voulez : sur votre ordinateur, dans un dépôt git ou sur un serveur WebDAV.', create: 'Nouveau carnet' },
    { line: await tab.run(() => document.querySelector('.bc-desktop-activation--plan-line')?.textContent?.trim()), create: list[0]?.title });
  if (process.env.BC_SHOTS) await shot(tab, 'access-7m-forfait-bureau-mac');
  tab.ws.close();

  console.log('Desktop activation, Benthic+ with no logbook yet (bureau-apres-connexion-btplus)');
  tab = await open({ noLogbook: true, signedIn: true, granted: true, daysAgo: 0, plan: 'plus', planEndsOn: '2027-12-03', store: 'google' });
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-activation--plan'));
  await sleep(500);
  r = await tab.run(() => ({
    pill: document.querySelector('.bc-desktop-activation--plan .bc-plan-pill')?.textContent?.trim(),
    kind: document.querySelector('.bc-desktop-activation--plan-kind > span:last-child')?.textContent?.trim(),
    discover: document.querySelectorAll('.bc-desktop-first-launch .bc-first-launch--text-button').length,
  }));
  expect('plan Benthic+: the pill, the end day as « 3 déc. 2027 », no « Découvrir Benthic+ »', { pill: 'Benthic+', kind: 'Abonnement annuel · Jusqu’au 3 déc. 2027', discover: 0 }, { ...r, kind: plain(r.kind) });
  if (process.env.BC_SHOTS) await shot(tab, 'access-9-forfait-btplus');
  await tab.run(() => document.querySelector('.bc-desktop-activation--plan .bc-desktop-activation--link')?.click());
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-plan-sheet li'));
  await sleep(400);
  r = await tab.run(() => ({
    items: document.querySelectorAll('.bc-desktop-plan-sheet li').length,
    manage: document.querySelector('.bc-desktop-plan-sheet a.bc-desktop-plan-sheet--link')?.getAttribute('href'),
  }));
  expect('plan Benthic+: four rows and « Gérer l’abonnement » to Google Play', { items: 4, manage: 'https://play.google.com/store/account/subscriptions' }, r);
  if (process.env.BC_SHOTS) await shot(tab, 'access-10-votre-forfait-btplus');
  tab.ws.close();

  console.log('Desktop activation, Benthic+ ended and no purchase: « Aucun forfait actif » (bureau-compte-sans-forfait)');
  tab = await open({ noLogbook: true, signedIn: true, granted: false, daysAgo: 0, endedOn: '2026-11-20', store: 'google', dataDeletedOn: '2027-02-18' });
  await waitFor(tab, () => /Aucun forfait/.test(document.querySelector('.bc-desktop-first-launch .bc-first-launch--title')?.textContent ?? ''));
  await sleep(500);
  list = await rows(tab);
  r = await tab.run(() => ({
    note: document.querySelector('.bc-desktop-activation--note')?.textContent?.trim(),
    other: [...document.querySelectorAll('.bc-desktop-first-launch .bc-first-launch--text-button')].map((b) => b.textContent.trim()).join('|'),
  }));
  expect('no plan: the store’s renewal, the purchase, the sample, when the data goes; no link under them', {
    rows: 'Renouveler Benthic+|Acheter Benthic Desktop|Essayer avec un carnet d’exemple',
    renew: 'https://play.google.com/store/account/subscriptions',
    other: '',
    note: true,
  }, { rows: list.map((x) => x.title).join('|'), renew: list[0]?.href, other: r.other, note: /18 févr\. 2027/.test(plain(r.note) ?? '') });
  if (process.env.BC_SHOTS) await shot(tab, 'access-11-sans-forfait');
  // The account button and its menu (task 2026-12-12-587).
  const menu = () => tab.run(() => {
    const m = document.querySelector('.bc-no-plan-account--menu');
    return {
      open: !!m,
      notice: m?.querySelector('.bc-no-plan-account--notice')?.textContent.trim(),
      entries: [...(m?.querySelectorAll('[role="menuitem"]') ?? [])].map((b) => b.textContent.trim()).join('|'),
      focus: document.activeElement?.textContent.trim(),
    };
  });
  const press = (key) => tab.run((k) => { document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); return 1; }, key);
  expect('no plan: the account button names the account and its notice, with a red dot', { label: 'Compte : diver@benthic.test, un avis', dot: true },
    await tab.run(() => ({ label: document.querySelector('.bc-no-plan-account--button')?.getAttribute('aria-label'), dot: !!document.querySelector('.bc-no-plan-account--dot') })));
  await tab.run(() => { document.querySelector('.bc-no-plan-account--button').click(); return 1; });
  await sleep(200);
  r = await menu();
  expect('no plan: the menu has the notice and the two entries, the first one focused', { open: true, notice: 'Votre abonnement Benthic+ a pris fin le 20 nov. 2026.', entries: 'Se connecter avec un autre compte|Se déconnecter', focus: 'Se connecter avec un autre compte' }, { ...r, notice: plain(r.notice) });
  await press('ArrowDown');
  expect('no plan: the arrows move in the menu', 'Se déconnecter', (await menu()).focus);
  await press('Escape');
  await sleep(100);
  expect('no plan: Escape closes the menu', false, (await menu()).open);
  await tab.run(() => { document.querySelector('.bc-no-plan-account--button').click(); return 1; });
  await sleep(200);
  await tab.run(() => { document.querySelectorAll('.bc-no-plan-account--entry')[0].click(); return 1; });
  await waitFor(tab, () => !document.querySelector('.bc-no-plan-account') && !!document.querySelector('.bc-desktop-first-launch input[type="email"]'));
  expect('no plan: « Se connecter avec un autre compte » opens the sign-in', true, await tab.run(() => !!document.querySelector('.bc-desktop-first-launch input[type="email"]')));
  tab.ws.close();
  tab = await open({ noLogbook: true, signedIn: true, granted: false, daysAgo: 0 });
  await waitFor(tab, () => !!document.querySelector('.bc-no-plan-account--button'));
  expect('no plan, nothing ended: no red dot', false, await tab.run(() => !!document.querySelector('.bc-no-plan-account--dot')));
  await tab.run(() => { document.querySelector('.bc-no-plan-account--button').click(); return 1; });
  await sleep(200);
  await tab.run(() => { document.querySelectorAll('.bc-no-plan-account--entry')[1].click(); return 1; });
  await waitFor(tab, () => /Pour commencer/.test(document.querySelector('.bc-desktop-first-launch .bc-first-launch--title')?.textContent ?? ''));
  expect('no plan: « Se déconnecter » goes back to « Pour commencer »', false, await tab.run(() => !!document.querySelector('.bc-no-plan-account')));
  tab.ws.close();

  console.log('Desktop sample logbook (bureau-carnet-exemple)');
  tab = await openTab(1440, 900, false, false, true, { theme: 'md', query: 'sample=1', access: { noLogbook: true, signedIn: false } });
  await closeOtherTabs?.(tab.targetId);
  await waitFor(tab, () => !!document.querySelector('.bc-access-banner--sample'));
  await sleep(800);
  r = await tab.run(() => ({
    band: document.querySelector('.bc-access-banner--sample .bc-access-banner--text')?.textContent?.replace(/\s+/g, ' ').trim(),
    actions: [...document.querySelectorAll('.bc-access-banner--sample .bc-access-banner--button')].map((b) => b.textContent.replace(/, (Ouvre une autre app|Opens another app)$/, '').trim()).join('|'),
    avatar: !!document.querySelector('.bc-account-avatar'),
    screen: !!document.querySelector('.bc-desktop-first-launch'),
    readOnly: document.documentElement.classList.contains('bc-access-read-only'),
  }));
  expect('sample: the light-blue band, no account avatar, no activation screen, not read only', {
    band: 'Carnet d’exemple. Explorez librement : rien n’est gardé. Votre propre carnet demande Benthic Desktop ou Benthic+. Comparer les offres',
    actions: 'Acheter Benthic Desktop|Se connecter', avatar: false, screen: false, readOnly: false,
  }, r);
  if (process.env.BC_SHOTS) await shot(tab, 'access-12-carnet-exemple');
  tab.ws.close();

  console.log('Desktop access, day 26 without a check: the yellow band');
  tab = await open({ signedIn: true, granted: true, daysAgo: 26 });
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-logbook--row'));
  await sleep(500);
  r = await tab.run(() => ({
    band: document.querySelector('.bc-access-banner--text')?.textContent?.replace(/\s+/g, ' ').trim(),
    retry: [...document.querySelectorAll('.bc-access-banner--button')].map((b) => b.textContent.replace(/, (Ouvre une autre app|Opens another app)$/, '').trim()),
    readOnlyClass: document.documentElement.classList.contains('bc-access-read-only'),
    plus: [...document.querySelectorAll('[class*="bc-fab"]')].some((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0),
    rowsEditable: document.querySelectorAll('.bc-desktop-logbook--row').length > 0,
    bandTop: Math.round(document.querySelector('.bc-access-banner').getBoundingClientRect().top),
    bandH: Math.round(document.querySelector('.bc-access-banner').getBoundingClientRect().height),
    railTop: Math.round(document.querySelector('.bc-nav-rail')?.getBoundingClientRect().top ?? -1),
  }));
  expect('access: from day 25 the yellow band asks to connect, with Réessayer', {
    band: 'Benthic n’a pas pu vérifier votre compte depuis 26 jours. Connectez-vous à Internet d’ici 4 jours pour garder l’accès.', retry: 'Réessayer', readOnlyClass: false, rowsEditable: true,
  }, { band: r.band, retry: r.retry.join('|'), readOnlyClass: r.readOnlyClass, rowsEditable: r.rowsEditable });
  // Under the 36 px title bar that holds the menus (task 2026-12-14-601: the app draws it, so it is in the page now).
  expect('access: the band is right under the title bar and pushes the rail down', { bandTop: 36, railBelow: true, plus: true }, { bandTop: r.bandTop, railBelow: r.railTop >= r.bandTop + r.bandH, plus: r.plus });
  if (process.env.BC_SHOTS) await shot(tab, 'access-3-avertissement');
  tab.ws.close();

  console.log('Desktop access, day 10: nothing shown');
  tab = await open({ signedIn: true, granted: true, daysAgo: 10 });
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-logbook--row'));
  expect('access: within 25 days there is no band', { band: false }, await tab.run(() => ({ band: !!document.querySelector('.bc-access-banner') })));
  tab.ws.close();

  console.log('Desktop access, the right ended: the read-only logbook');
  tab = await open({ signedIn: true, granted: false, daysAgo: 3, endedOn: '2026-11-20' });
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-logbook--row'));
  await sleep(600);
  r = await tab.run(() => ({
    band: document.querySelector('.bc-access-banner--readOnly .bc-access-banner--text')?.textContent?.replace(/\s+/g, ' ').trim(),
    actions: [...document.querySelectorAll('.bc-access-banner--button')].map((b) => b.textContent.replace(/, (Ouvre une autre app|Opens another app)$/, '').trim()),
    readOnlyClass: document.documentElement.classList.contains('bc-access-read-only'),
    fab: [...document.querySelectorAll('[class*="bc-fab"]')].some((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0),
  }));
  // Task 483 (bureau-acces-lecture-seule): « Exporter le carnet » and « Acheter Benthic Desktop »; « Se connecter » and « Renouveler » are gone.
  expect('access: the grey band says when the right ended and offers export and the purchase', { actions: 'Exporter le carnet|Acheter Benthic Desktop', readOnlyClass: true, fab: false },
    { actions: r.actions.join('|'), readOnlyClass: r.readOnlyClass, fab: r.fab });
  expect('access: the band text, the date as « 20 nov. 2026 », renewing on the phone or tablet', {
    band: 'Lecture seule. Votre accès Benthic+ a pris fin le 20 nov. 2026. Vous pouvez consulter et exporter le carnet ; rien ne s’ajoute, ne se modifie ni ne se synchronise. Renouvelez Benthic+ sur votre téléphone ou votre tablette.',
  }, { band: plain(r.band) });
  if (process.env.BC_SHOTS) await shot(tab, 'access-4-lecture-seule');

  // A dive opens and reads; its fields are plain text, an empty one shows a dash; nothing edits.
  await tab.run(() => document.querySelector('.bc-desktop-logbook--row')?.click());
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-edit-field, .bc-desktop-dive-fields'));
  await sleep(800);
  r = await tab.run(() => {
    const live = (s) => [...document.querySelectorAll(s)].filter((e) => !e.closest('.bc-pane-opening'));
    const dashes = live('.bc-desktop-edit-field--value').filter((e) => e.textContent.trim() === '—').length;
    return {
      editable: live('.bc-desktop-edit-field--rest').length,
      plain: live('.bc-desktop-edit-field--value').length,
      dashes,
      chipsAdd: live('.bc-desktop-chips--add').filter((e) => getComputedStyle(e).display !== 'none').length,
    };
  });
  expect('access: in a dive no field is editable, empty ones show a dash and no chip can be added', { editable: 0, hasPlain: true, hasDash: true, chipsAdd: 0 },
    { editable: r.editable, hasPlain: r.plain > 0, hasDash: r.dashes > 0, chipsAdd: r.chipsAdd });
  if (process.env.BC_SHOTS) await shot(tab, 'access-5-plongee-lecture-seule');

  // The core refuses a write under the screens, and still reads.
  r = await tab.run(async () => {
    const lb = await import('/src/lib/logbook.svelte.js');
    const outcome = { dives: lb.logbook.dives.length };
    try {
      await lb.saveDiveChanges(lb.logbook.dives[0].id, { notes: 'x' });
      outcome.edit = 'accepted';
    } catch (e) {
      outcome.edit = e?.code ?? String(e?.message);
    }
    return outcome;
  });
  expect('access: the core refuses a write while read only, and still reads', { edit: 'READ_ONLY', reads: true }, { edit: r.edit, reads: r.dives > 0 });

  tab.ws.close();

  console.log('Desktop access, Benthic+ of the App Store ended, on a Mac: « Renouveler Benthic+ » (bureau-acces-lecture-seule-macos)');
  tab = await openTab(1440, 900, false, false, true, { theme: 'md', platform: 'darwin', access: { signedIn: true, granted: false, daysAgo: 3, endedOn: '2026-11-20', store: 'apple' } });
  await closeOtherTabs?.(tab.targetId);
  await waitFor(tab, () => !!document.querySelector('.bc-access-banner--readOnly'));
  await sleep(600);
  r = await tab.run(() => ({
    band: document.querySelector('.bc-access-banner--readOnly .bc-access-banner--text')?.textContent?.replace(/\s+/g, ' ').trim(),
    actions: [...document.querySelectorAll('.bc-access-banner--button')].map((b) => b.textContent.replace(/, (Ouvre une autre app|Opens another app)$/, '').trim()).join('|'),
    renew: [...document.querySelectorAll('.bc-access-banner--button')].pop()?.getAttribute('href'),
  }));
  expect('access on a Mac: export, buy and renew in the App Store; no « sur votre téléphone »', {
    actions: 'Exporter le carnet|Acheter Benthic Desktop|Renouveler Benthic+', renew: 'https://apps.apple.com/account/subscriptions', phone: false,
  }, { actions: r.actions, renew: r.renew, phone: /téléphone/.test(r.band ?? '') });
  if (process.env.BC_SHOTS) await shot(tab, 'access-4m-lecture-seule-mac');
  tab.ws.close();

  console.log('Desktop access, the grace period is over');
  tab = await open({ signedIn: true, granted: true, daysAgo: 31 });
  await waitFor(tab, () => /30.jours/.test(document.querySelector('.bc-access-banner--readOnly')?.textContent ?? ''));
  await sleep(300);
  expect('access: 31 days after the last check the logbook is read only', { band: true, text: true }, await tab.run(() => {
    const band = document.querySelector('.bc-access-banner--readOnly');
    return { band: !!band, text: /30.jours/.test(band?.textContent ?? '') };
  }));
  if (process.env.BC_SHOTS) await shot(tab, 'access-6-delai-depasse');
  tab.ws.close();

  console.log('Desktop access, signed in with the right: the logbook is not read only');
  tab = await open({ signedIn: true, granted: true, daysAgo: 1 });
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-logbook--row'));
  await sleep(500);
  expect('access: with the right there is no band and the + button is there', { band: false, readOnlyClass: false }, await tab.run(() => ({
    band: !!document.querySelector('.bc-access-banner'),
    readOnlyClass: document.documentElement.classList.contains('bc-access-read-only'),
  })));
  tab.ws.close();

  console.log('Desktop account sheet, Benthic Desktop (bureau-compte-forfait-bureau)');
  tab = await open({ signedIn: true, granted: true, daysAgo: 0, plan: 'bureau' });
  await waitFor(tab, () => !!document.querySelector('.bc-account-avatar'));
  await sleep(500);
  await tab.run(() => document.querySelector('.bc-account-avatar')?.click());
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-account--bureau'));
  await sleep(400);
  r = await tab.run(() => ({
    status: document.querySelector('.bc-desktop-account--bureau .bc-desktop-account--status')?.textContent?.trim(),
    row: document.querySelector('.bc-desktop-account--plan-label')?.textContent?.trim(),
    pill: document.querySelector('.bc-desktop-account--plan .bc-plan-pill')?.textContent?.trim(),
    kind: document.querySelector('.bc-desktop-account--plan-line > span:last-child')?.textContent?.trim(),
    kept: document.querySelector('.bc-desktop-account--kept-title')?.textContent?.trim(),
    checked: /^Forfait vérifié à /.test(document.querySelector('.bc-desktop-account--kept-line')?.textContent?.trim() ?? ''),
    backup: [...document.querySelectorAll('.bc-desktop-account--entry-title')].map((e) => e.textContent.trim()).join('|'),
  }));
  expect('account Bureau: the plan, the logbook kept here, when the plan was checked, no backup', {
    status: true, row: 'Votre forfait', pill: 'Benthic Desktop', kind: 'Achat unique', kept: 'Carnet enregistré où vous voulez', checked: true, backup: 'Réglages|À propos',
  }, { ...r, status: /^Benthic Desktop · \d+ plongées?$/.test(plain(r.status) ?? '') });
  if (process.env.BC_SHOTS) await shot(tab, 'access-13-compte-bureau');
  await tab.run(() => document.querySelector('.bc-desktop-account--plan')?.click());
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-plan-sheet li'));
  expect('account Bureau: « Votre forfait » opens the plan', { items: 3 }, { items: await tab.run(() => document.querySelectorAll('.bc-desktop-plan-sheet li').length) });
  tab.ws.close();

  console.log('Desktop account sheet, Benthic+ (bureau-compte-forfait-btplus)');
  tab = await openTab(1440, 900, false, false, true, { theme: 'md', plus: true, access: { signedIn: true, granted: true, daysAgo: 0, plan: 'plus', planEndsOn: '2027-12-03', store: 'google' } });
  await closeOtherTabs?.(tab.targetId);
  await waitFor(tab, () => !!document.querySelector('.bc-account-avatar'));
  await sleep(500);
  await tab.run(() => document.querySelector('.bc-account-avatar')?.click());
  await waitFor(tab, () => !!document.querySelector('.bc-desktop-account--plan'));
  await sleep(400);
  r = await tab.run(() => ({
    pill: document.querySelector('.bc-desktop-account--plan .bc-plan-pill')?.textContent?.trim(),
    kind: document.querySelector('.bc-desktop-account--plan-line > span:last-child')?.textContent?.trim(),
  }));
  expect('account Benthic+: « Votre forfait » with the end day', { pill: 'Benthic+', kind: 'Jusqu’au 3 déc. 2027' }, { ...r, kind: plain(r.kind) });
  if (process.env.BC_SHOTS) await shot(tab, 'access-14-compte-btplus');
  tab.ws.close();
  void text;
}
