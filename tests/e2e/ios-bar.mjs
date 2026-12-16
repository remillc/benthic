// SPDX-License-Identifier: GPL-2.0
// The iPhone's bar, the Benthic+ pill and the iOS alert dim (task 2026-12-02-479, to-dos #287, #288, #289), run by
// tests/e2e/navigation.mjs (`--ios-bar-only`) on the iPhone (390x844, iOS look):
//  - every page with a back button that the task lists (account, settings, backup, about, diver profile, site card,
//    equipment) draws the app's iOS bar: no bar background and no line under it, the back button a white capsule with a
//    soft shadow holding a dark chevron and the previous page's name, the title bold 17 pt and aligned left, after it;
//  - the « Benthic+ » pill (Gérer le compte, diver profile) starts with the ✦ star, never a « + »;
//  - an iOS alert (Framework7's dialog and the app's own dialogs) dims the page with black at 20 %;
//  - the bars the app draws itself (« Site de la plongée », « Décaler l’heure ») have « Annuler » at their left edge;
//  - on the iPad (1180x820), the bar of the profile's detail pane (a service reminder) has its title at its own start
//    (to-do #364).
// With BC_SHOTS=<folder>: a screenshot of each page.

/**
 * @param {object} h the harness of navigation.mjs, with openPlusTab and shot
 */
export async function iosBarFlows(h) {
  const { openPlusTab, sleep, expect, shot, tapDive } = h;
  const wait = async (tab, check, arg, tries = 60) => {
    for (let i = 0; i < tries; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  const open = async (tab, path) => {
    await tab.run(async (p) => (await import('/src/lib/navigation.svelte.js')).openOver(p), path);
    await sleep(1200);
    // The bar read next is the page's own: wait for the router to be on it (a slow machine took longer than the pause).
    await wait(tab, (p) => [...document.querySelectorAll('.view')].some((v) => /** @type {any} */ (v).f7View?.router?.currentRoute?.url?.startsWith(p.split('?')[0])), path, 25);
  };
  // Back, then the views at rest: a page opened while the Back still ran was dropped by the router guard.
  const back = async (tab) => {
    await tab.run(() => window.dispatchEvent(new Event('bc:back')));
    await sleep(600);
    await h.atRest(tab);
  };

  /** The bar of the page shown: its background, the back button and the title. */
  const readBar = (tab) =>
    tab.run(() => {
      const shown = (e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth;
      };
      const page = [...document.querySelectorAll('.view.tab-active .page-current')].filter(shown).pop();
      const bar = page?.querySelector(':scope > .navbar') ?? [...document.querySelectorAll('.view.tab-active .navbar')].filter(shown).pop();
      const bg = bar?.querySelector('.navbar-bg');
      const bgCss = bg ? getComputedStyle(bg) : null;
      const link = bar?.querySelector('.left a.link.back, .left a.bc-back-link--guarded');
      const capsule = link?.closest('.left');
      // The capsule is the back link itself or the glass block around it, whichever is drawn.
      const drawn = [link, capsule].filter(Boolean).map((e) => ({ e, css: getComputedStyle(e) })).find(({ css }) => css.backgroundColor !== 'rgba(0, 0, 0, 0)' && css.backgroundColor !== 'transparent');
      const chevron = link?.querySelector('.icon-back');
      const title = bar?.querySelector('.title');
      const titleCss = title ? getComputedStyle(title) : null;
      const rgb = (c) => (c ?? '').match(/[\d.]+/g)?.map(Number) ?? [];
      const bgColor = rgb(bgCss?.backgroundColor);
      const capsuleColor = rgb(drawn?.css.backgroundColor);
      const chevronColor = rgb(chevron ? getComputedStyle(chevron).backgroundColor !== 'rgba(0, 0, 0, 0)' ? getComputedStyle(chevron).backgroundColor : getComputedStyle(chevron).color : '');
      const linkBox = (drawn?.e ?? link)?.getBoundingClientRect();
      const titleBox = title?.getBoundingClientRect();
      const titleText = title?.querySelector('.bc-ios-bar--text') ?? title;
      const textRange = document.createRange();
      if (titleText) textRange.selectNodeContents(titleText);
      const textBox = titleText ? textRange.getBoundingClientRect() : null;
      return {
        found: !!bar && !!link,
        label: [...(link?.querySelectorAll('span:not(.bc-sr-only)') ?? [])].map((e) => e.textContent).join('').trim(),
        noBackground: !bgCss || bgCss.display === 'none' || bgCss.visibility === 'hidden' || bgColor.length === 0 || bgColor[3] === 0 || Number(bgCss.opacity) === 0,
        noLine: !bgCss || bgCss.display === 'none' || (parseFloat(bgCss.borderBottomWidth) || 0) === 0 || bgCss.borderBottomStyle === 'none',
        whiteCapsule: capsuleColor.length >= 3 && capsuleColor.slice(0, 3).every((v) => v >= 240) && (capsuleColor[3] ?? 1) >= 0.7,
        shadow: !!drawn && drawn.css.boxShadow !== 'none',
        round: !!drawn && parseFloat(drawn.css.borderTopLeftRadius) >= (linkBox?.height ?? 0) / 2 - 1,
        darkChevron: chevronColor.length >= 3 && chevronColor.slice(0, 3).every((v) => v <= 60),
        titleSize: titleCss?.fontSize ?? '',
        titleBold: Number(titleCss?.fontWeight ?? 0) >= 700,
        titleLeft: !!textBox && !!linkBox && textBox.left >= linkBox.right && textBox.left - linkBox.right <= 24,
        title: (title?.textContent ?? '').trim(),
        titleWhole: !title || title.scrollWidth <= title.clientWidth + 0.5,
        compact: !!link?.classList.contains('bc-back-link--compact'),
        page: page?.getAttribute('data-name') ?? '',
      };
    });

  const want = { found: true, noBackground: true, noLine: true, whiteCapsule: true, shadow: true, round: true, darkChevron: true, titleSize: '17px', titleBold: true, titleLeft: true, titleWhole: true };

  console.log('iPhone, 390x844: the iOS bar on every page with a back button, the Benthic+ star, the alert dim');
  const tab = await openPlusTab(390, 844, true, false, false, { theme: 'ios' });
  try {
    await wait(tab, () => !!document.querySelector('a[href^="/dives/"]'));
    await sleep(800);
    const site = await tab.run(() => [...document.querySelectorAll('a[href^="/sites/"]')].map((a) => a.getAttribute('href')).find((h) => /^\/sites\/[0-9a-f-]{6,}$/.test(h ?? '')) ?? '');
    const siteHref = site || (await tab.run(async () => {
      const { logbook } = await import('/src/lib/logbook.svelte.js');
      const s = (logbook.sites ?? []).find((x) => x.uuid);
      return s ? `/sites/${s.uuid}` : '';
    }));

    // A computer of the logbook, for its edit page.
    await open(tab, '/settings/computers/');
    const computerHref = await tab.run(() => [...document.querySelectorAll('a[href^="/settings/computers/edit"]')].map((a) => a.getAttribute('href')).pop() ?? '');
    await back(tab);

    /** [route, the back button's visible name ('': the chevron alone; null: not checked), title ('': none), mock-up] */
    const pages = [
      ['/account/backup', 'Compte', 'Sauvegarde', 'ios-sauvegarde'],
      ['/account/backup/dive/', 'Sauvegarde', 'Une version d’une plongée', 'ios-sauvegarde-plongee'],
      ['/about', 'Réglages', 'À propos', 'ios-apropos'],
      ['/settings/display', 'Réglages', 'Affichage', 'ios-reglages-affichage'],
      ['/settings/language', '', 'Langue et formats', 'ios-reglages-langue'],
      ['/settings/units', 'Réglages', 'Unités', 'ios-reglages-unites'],
      ['/settings/notifications', 'Réglages', 'Notifications', 'ios-reglages-notifications'],
      ['/settings/equipment', 'Réglages', 'Équipement', 'ios-reglages-equipement'],
      ['/settings/decompression', '', 'Profil et décompression', 'ios-reglages-profil-deco'],
      ['/settings/gases', 'Réglages', 'Gaz et recycleur', 'ios-reglages-gaz'],
      ['/settings/tools', 'Réglages', 'Outils', 'ios-reglages-outils'],
      ['/settings/cylinders/', 'Retour', 'Types de bouteilles', 'ios-reglages2-bouteilles'],
      ['/settings/weights/', null, 'Types de lest', 'ios-reglages2-lest'],
      ['/profile/gear/', 'Mon profil', 'Équipement', 'ios-profil-equipement'],
      ['/profile/maintenance/', 'Équipement', 'Entretien', 'ios-ent-liste'],
      ...(siteHref ? [[siteHref, 'Sites', '', 'ios-sites-fiche']] : []),
      // The edit pages of Réglages (to-do #309): the capsule leads back through the leave guard.
      ['/settings/cylinders/new', 'Types de bouteilles', 'Nouveau type', 'ios-reglages2-bouteille-vos-modifier'],
      // A long title beside « ‹ Types de bouteilles »: the capsule shows the chevron alone, the title is whole (task 479).
      ['/settings/cylinders/type?name=AL80', 'Types de bouteilles', 'Modifier le type', 'ios-reglages2-bouteille-vos-modifier-long'],
      ['/settings/weights/new', 'Types de lest', 'Nouveau type de lest', 'ios-reglages2-lest-modifier'],
      ...(computerHref ? [[computerHref, 'Ordinateurs du carnet', '', 'ios-reglages-ordinateur-modifier']] : []),
    ];
    for (const [route, label, title, mock] of pages) {
      await open(tab, route);
      await wait(tab, () => !!document.querySelector('.view.tab-active .page-current .navbar .left :is(a.link.back, a.bc-back-link--guarded), .view.tab-active .navbar .left :is(a.link.back, a.bc-back-link--guarded)'));
      await sleep(300);
      const bar = await readBar(tab);
      if (process.env.BC_SHOTS) await shot(tab, `ios-bar-${mock}`);
      // A page without a title in its bar (the site card) has only the back button to check.
      const keys = Object.keys(want).filter((k) => title || !['titleSize', 'titleBold', 'titleLeft', 'titleWhole'].includes(k));
      const pick = (o) => Object.fromEntries(keys.map((k) => [k, o[k]]));
      expect(`iPhone ${route}: the iOS bar (capsule back button, bold 17 pt title on the left, no bar background or line)`, pick(want), pick(bar));
      // Short of room for the label and the whole title, the chevron alone: Modifier le type, Nouveau type de lest, and
      // Équipement (its « + », search and « ⋯ » capsule leave no room for « Mon profil »).
      if (route.includes('?name=') || route === '/settings/weights/new' || route === '/profile/gear/') expect(`iPhone ${route}: short of room, the capsule shows the chevron alone`, { compact: true }, { compact: bar.compact });
      else if (title) expect(`iPhone ${route}: with room, the capsule shows its label`, { compact: false }, { compact: bar.compact });
      if (label !== null) expect(`iPhone ${route}: the back button shows ${label ? `« ${label} »` : 'the chevron alone'}`, { label }, { label: bar.label });
      expect(`iPhone ${route}: the title`, { title }, { title: bar.title });
      if (route === siteHref) {
        // ios-sites-fiche: « Modifier » as text in the bar, no share or pencil icon; the map edge to edge right under the bar, then the name.
        const card = await tab.run(() => {
          const page = [...document.querySelectorAll('.view.tab-active .page-current')].pop();
          const map = page?.querySelector('.bc-site-sheet--map');
          const h1 = page?.querySelector('.bc-site-sheet--head h1');
          const r = map?.getBoundingClientRect();
          const right = page?.querySelector('.navbar .right');
          return {
            edit: right?.querySelector('a.bc-site-sheet--edit')?.textContent.trim() ?? '',
            icons: right?.querySelectorAll('a.icon-only').length ?? -1,
            mapFirst: !!map && !!h1 && r.bottom <= h1.getBoundingClientRect().top,
            edgeToEdge: !!r && Math.round(r.left) === 0 && Math.round(r.width) === innerWidth,
          };
        });
        expect(`iPhone ${route}: the site card follows ios-sites-fiche`, { edit: 'Modifier', icons: 0, mapFirst: true, edgeToEdge: true }, card);
        const rows = () =>
          tab.run(() => {
            const page = [...document.querySelectorAll('.view.tab-active .page-current')].pop();
            return [...(page?.querySelectorAll('.bc-site-sheet--ios-row') ?? [])].map((r) => {
              const v = r.querySelector('.bc-site-sheet--ios-value');
              return `${r.querySelector('.bc-site-sheet--ios-label')?.textContent.trim()}=${v?.textContent.trim()}|${Math.round(r.getBoundingClientRect().height)}|${v && v.scrollHeight <= 23 ? 'one' : 'more'}|${!!r.querySelector('svg')}`;
            }).join(' ');
          });
        expect(`iPhone ${route}: Description and Notes as one-line iOS rows, « Aucune › » when empty`, { rows: 'Description=Aucune|44|one|true Notes=Aucune|44|one|true' }, { rows: await rows() });
        // A filled description: its text on the one line, cut short when long.
        const uuid = route.split('/').pop();
        await tab.run(async (uuid) => {
          const { siteChange } = await import('/src/lib/sites.svelte.js');
          await siteChange({ action: 'edit', uuid, field: 'description', value: 'Arche sous-marine couverte d’anémones, courant fort à marée montante, mise à l’eau par le quai.' });
          return 1;
        }, uuid);
        await sleep(800);
        await sleep(200);
        const filled = await rows();
        if (process.env.BC_SHOTS) await shot(tab, 'ios-bar-ios-sites-fiche-description');
        const first = filled.split(' Notes=')[0];
        expect(`iPhone ${route}: a filled description shows its text on the one line`, { starts: true, oneLine: true }, { starts: first.startsWith('Description=Arche sous-marine'), oneLine: first.endsWith('|44|one|true') });
        await tab.run(async (uuid) => {
          const { siteChange } = await import('/src/lib/sites.svelte.js');
          await siteChange({ action: 'edit', uuid, field: 'description', value: '' });
          return 1;
        }, uuid);
      }
      if (route.includes('/new') || route.includes('/computers/edit') || route.includes('/cylinders/type')) {
        // The guarded capsule, touched with nothing changed, leaves the edit page.
        await tab.run(() => ([...document.querySelectorAll('.view.tab-active .page-current .navbar .left a.bc-back-link--guarded')].pop()?.click(), 1));
        await sleep(900);
        const left = await tab.run((r) => !(document.querySelector('.view.tab-active')?.f7View?.router?.currentRoute?.url ?? '').startsWith(r.split('?')[0]), route);
        expect(`iPhone ${route}: the back capsule leaves the unchanged edit page`, { left: true }, { left });
        continue;
      }
      await back(tab);
    }

    // The Benthic+ pill: the ✦ star, never a « + ».
    const pills = (tab) =>
      tab.run(() =>
        [...document.querySelectorAll('.bc-plus-chip')]
          .filter((e) => e.getBoundingClientRect().width > 0)
          .map((e) => ({ star: !!e.querySelector('svg path[d^="M12 3l1.8 5.2"]'), text: e.textContent.trim() })),
      );
    await open(tab, '/profile');
    await sleep(300);
    const profilePills = await pills(tab);
    if (process.env.BC_SHOTS) await shot(tab, 'ios-bar-ios-profil-plongeur');
    expect('iPhone, diver profile: every Benthic+ pill starts with the ✦ star', { pills: true, star: true }, { pills: profilePills.length > 0, star: profilePills.every((p) => p.star && !p.text.startsWith('+')) });
    await back(tab);
    await tab.run(async () => (await import('/src/lib/navigation.svelte.js')).openManageAccount());
    await wait(tab, () => !!document.querySelector('.bc-account-manage'));
    await sleep(700);
    const managePills = await pills(tab);
    if (process.env.BC_SHOTS) await shot(tab, 'ios-bar-compte-ios-connecte');
    expect('iPhone, Gérer le compte: every Benthic+ pill starts with the ✦ star', { pills: true, star: true }, { pills: managePills.length > 0, star: managePills.every((p) => p.star && !p.text.startsWith('+')) });
    await tab.run(async () => ((await import('/src/lib/navigation.svelte.js')).navigation.manageOpen = false, 1));
    await sleep(600);
    expect('iPhone: no « + Benthic+ » text anywhere in the app', { found: false }, { found: await tab.run(() => /\+\s*Benthic\+/.test(document.body.innerText)) });

    // The iOS alerts: Framework7's dialog and the app's own (Md3Dialog) dim the page at 20 %.
    await tab.run(async () => {
      const f7 = document.querySelector('.view.tab-active').f7View.app;
      f7.dialog.alert('Probe', 'Probe');
      return 1;
    });
    await sleep(600);
    const f7Dim = await tab.run(() => getComputedStyle(document.querySelector('.dialog-backdrop.backdrop-in') ?? document.body).backgroundColor);
    if (process.env.BC_SHOTS) await shot(tab, 'ios-bar-alert');
    expect('iPhone: an iOS alert dims the page with black at 20 %', { dim: 'rgba(0, 0, 0, 0.2)' }, { dim: f7Dim });
    await tab.run(async () => (document.querySelector('.view.tab-active').f7View.app.dialog.close(), 1));
    await sleep(500);
    // Md3Dialog: its scrim rule for the iOS look (the class is scoped, so the rule is read from the style sheets once the
    // component is loaded).
    const md3Dim = await tab.run(async () => {
      await import('/src/components/Md3Dialog.svelte');
      await new Promise((r) => setTimeout(r, 300));
      const rules = [];
      const walk = (list) => {
        for (const r of list) {
          if (r.cssRules) walk(r.cssRules);
          // Md3Dialog's own rule only: a dialog that draws its scrim otherwise (PairConfirmDialog, opaque) has a rule of its own.
          if (r.selectorText && r.selectorText.replace(/\.svelte-[\w-]+/g, '').replace(/\s+/g, ' ').trim() === '.ios .bc-md3-dialog--scrim') rules.push(r);
        }
      };
      for (const sheet of document.styleSheets) {
        try {
          walk(sheet.cssRules);
        } catch {}
      }
      const value = rules.map((r) => /background(?:-color)?:\s*([^;]+)/.exec(r.style.cssText)?.[1] ?? '').filter(Boolean).pop() ?? '';
      const probe = document.createElement('div');
      probe.style.background = value;
      document.documentElement.appendChild(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });
    expect('iPhone: the app\'s own dialogs dim the page with black at 20 % too', 'rgba(0, 0, 0, 0.2)', md3Dim);
  } finally {
    tab.ws.close();
  }

  // « Annuler » of the bars the app draws itself: Framework7 gives every <button> the full width, which centred its text.
  console.log('iPhone, 390x844: « Annuler » at the left of the app\'s own bars');
  const phone = await openPlusTab(390, 844, true, false, false, { theme: 'ios' });
  try {
    /** Where the text of a button starts, its box and the title's left edge. */
    const cancelPlace = (button, title) =>
      phone.run(([button, title]) => {
        const textOf = (e) => {
          const range = document.createRange();
          range.selectNodeContents(e);
          return range.getBoundingClientRect();
        };
        const b = document.querySelector(button);
        const h = document.querySelector(title);
        if (!b || !h) return { text: '', start: null, clear: false };
        return { text: b.textContent.trim(), start: Math.round(textOf(b).left), clear: b.getBoundingClientRect().right <= textOf(h).left };
      }, [button, title]);

    await wait(phone, () => document.querySelectorAll('.page-current a.bc-dive-row--link').length >= 3);
    await sleep(800);
    // A dive checked by a long press, then ⋮ › « Décaler la date et l’heure… » (ios-carnet-decaler-heure).
    const first = await phone.run(() => {
      const r = document.querySelector('.page-current a.bc-dive-row--link').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + Math.min(r.height / 2, 30) };
    });
    await phone.touch('touchStart', first.x, first.y);
    await sleep(900);
    await phone.touch('touchEnd', first.x, first.y);
    await sleep(600);
    await phone.run(() => (document.querySelector('.bc-logbook--selection-more')?.click(), 1));
    await wait(phone, () => !!document.querySelector('.bc-logbook-menu.modal-in'));
    await sleep(400);
    await phone.run(() => ([...document.querySelectorAll('.bc-logbook-menu a')].find((a) => /Décaler la date/.test(a.textContent))?.click(), 1));
    await wait(phone, () => !!document.querySelector('.bc-shift-time--ios-cancel'));
    await sleep(800);
    if (process.env.BC_SHOTS) await shot(phone, 'ios-cancel-shift-time');
    expect('iPhone, « Décaler l’heure »: « Annuler » 16 px from the left edge, clear of the title', { text: 'Annuler', start: 16, clear: true }, await cancelPlace('.bc-shift-time--ios-cancel', '.bc-shift-time--ios-title'));
    await phone.run(() => (document.querySelector('.bc-shift-time--ios-cancel')?.click(), 1));
    await sleep(800);
    await back(phone);

    // A dive, the « Site » field (ios-choisir-site).
    await tapDive(phone);
    await wait(phone, () => !!document.querySelector('.bc-dive-detail [data-card="site"] .bc-desktop-edit-field--rest'));
    await sleep(800);
    await phone.run(() => (document.querySelector('.bc-dive-detail [data-card="site"] .bc-desktop-edit-field--rest').click(), 1));
    await wait(phone, () => !!document.querySelector('.bc-dive-site-chooser--cancel'));
    await sleep(800);
    if (process.env.BC_SHOTS) await shot(phone, 'ios-cancel-dive-site');
    expect('iPhone, « Site de la plongée »: « Annuler » 16 px from the left edge, clear of the title', { text: 'Annuler', start: 16, clear: true }, await cancelPlace('.bc-dive-site-chooser--cancel', '.bc-dive-site-chooser--title'));
  } finally {
    phone.ws.close();
  }

  // iPad, Profil › Entretien › a reminder (to-do #364): the title of the detail pane's bar starts its own bar, 32 px in
  // (ProfileFrame), not moved over the list beside it by Framework7's centring.
  console.log('iPad, 1180x820: the title of the profile pane\'s bar at the start of its bar');
  const ipad = await openPlusTab(1180, 820, true, false, false, { theme: 'ios' });
  try {
    const id = await ipad.run(async () => {
      const { change } = await import('/src/lib/inventory.svelte.js');
      let gearId = '';
      await change(async (inv) => {
        const reg = await inv.saveGear({ type: 'regulator', name: 'Probe regulator', purchasedOn: '2023-04-15' });
        const m = await inv.noteMaintenance({ gearId: reg.id, task: 'service' }, { kind: 'service', doneOn: '2025-01-10' });
        await inv.saveMaintenance({ id: m.id, gearId: reg.id, task: 'service', intervalMonths: 12, intervalDives: null });
        gearId = reg.id;
      });
      return gearId;
    });
    await open(ipad, `/profile/gear/${id}/maintenance`);
    await wait(ipad, () => !!document.querySelector('.page:has(.bc-pf--bar-main.bc-pf--three) > .navbar .title'));
    await sleep(800);
    const place = await ipad.run(() => {
      const page = [...document.querySelectorAll('.page:has(.bc-pf--bar-main.bc-pf--three)')].pop();
      const bar = page?.querySelector(':scope > .navbar');
      const title = bar?.querySelector('.title');
      const b = bar?.getBoundingClientRect();
      const r = title?.getBoundingClientRect();
      return { title: (title?.textContent ?? '').trim(), offset: b && r ? Math.round(r.left - b.left) : null };
    });
    if (process.env.BC_SHOTS) await shot(ipad, 'ios-bar-ipad-entretien-rappel');
    expect('iPad, a service reminder in the profile pane: the bar\'s title at the bar\'s start (its 16 px padding, the frame\'s 16 px margin)', { title: 'Entretien', offset: 32 }, place);
  } finally {
    ipad.ws.close();
  }
}
