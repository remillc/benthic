// SPDX-License-Identifier: GPL-2.0
// The segmented buttons against their mock-ups, run by tests/e2e/navigation.mjs (`--segmented-only`). One representative
// screen per look of ButtonGroup and per device; the values are the mock-ups' own, measured in Chrome (branch
// fix/segmented-match-mockups, 30 November 2026):
//   one segmented look (Christian, 30 November 2026): the connected group is gone; the unit system is the outlined group
//   of the forms on Android (reglages-notifications-android) and the desktop look in the desktop Réglages;
//   iOS segmented control: ios-reglages-unites, 31 pt with 13 pt labels everywhere on iOS (« Mes sites / Carte mondiale »:
//   ios-sites-commun, ipad-sites-commun);
//   outlined (the forms): reglages-notifications-android, android-tablette-reglages-notifications-paysage;
//   outlined, desktop look: bureau-reglages-affichage (« Thème », « Unités »), bureau-outils-melangeur (Nitrox / Trimix);
//   rail: « Ce lest était » on every device (Christian, 30 November 2026: detail3-android, edition-equipement-plus-android,
//   detail-ordinateurs-android, bureau-carnet-onglet-equipement);
//   outlined, block look: bureau-carnet-onglet-gaz (dive mode);
//   secondary: mockups-release/bureau-profil-brevet (Recto / Verso).
// With BC_SHOTS=<folder>: a screenshot of each.

/** Reads the group whose options include `texts` (spaces of any width), visible on screen. */
function readGroup(texts) {
  const norm = (s) => s.replace(/[\s  ]+/g, ' ').trim();
  const g = [...document.querySelectorAll('[role=radiogroup]')].find((n) => n.getClientRects().length && texts.every((t) => [...n.querySelectorAll('[role=radio]')].some((b) => norm(b.textContent ?? '') === t)));
  if (!g) return null;
  const cs = getComputedStyle(g);
  const buttons = [...g.querySelectorAll('[role=radio]')];
  const chosen = buttons.find((b) => b.getAttribute('aria-checked') === 'true');
  const rest = buttons.find((b) => b.getAttribute('aria-checked') !== 'true');
  const c = chosen ? getComputedStyle(chosen) : null;
  const r = rest ? getComputedStyle(rest) : null;
  const svg = chosen?.querySelector('svg');
  const round = (v) => Math.round(v * 2) / 2;
  const pill = g.querySelector('.bc-button-group--pill');
  const p = pill ? getComputedStyle(pill) : null;
  const gr = g.getBoundingClientRect();
  const pcs = getComputedStyle(g.parentElement);
  const parentWidth = g.parentElement.clientWidth - parseFloat(pcs.paddingLeft) - parseFloat(pcs.paddingRight);
  return {
    height: round(g.getBoundingClientRect().height),
    radius: cs.borderTopLeftRadius,
    outline: parseFloat(cs.borderTopWidth) ? `${cs.borderTopWidth} ${cs.borderTopColor}` : 'none',
    separator: buttons[1] && parseFloat(getComputedStyle(buttons[1]).borderLeftWidth) ? `${getComputedStyle(buttons[1]).borderLeftWidth} ${getComputedStyle(buttons[1]).borderLeftColor}` : 'none',
    chosenBackground: c?.backgroundColor,
    chosenText: c?.color,
    chosenWeight: c?.fontWeight,
    chosenRadius: c ? `${c.borderTopLeftRadius} ${c.borderTopRightRadius}` : '',
    restBackground: r?.backgroundColor,
    restText: r?.color,
    restWeight: r?.fontWeight,
    background: cs.backgroundColor,
    padding: cs.padding,
    pill: p && p.opacity !== '0' ? p.backgroundColor : 'none',
    pillRadius: p?.borderTopLeftRadius ?? '',
    pillHeight: pill ? round(pill.getBoundingClientRect().height) : 0,
    pillOnChosen: !!(pill && chosen && Math.abs(pill.getBoundingClientRect().left - chosen.getBoundingClientRect().left) < 1 && Math.abs(pill.getBoundingClientRect().width - chosen.getBoundingClientRect().width) < 1),
    width: round(gr.width),
    fill: Math.abs(gr.width - parentWidth) < 1,
    fontSize: r?.fontSize,
    check: svg ? round(svg.getBoundingClientRect().width) : 0,
    radios: buttons.length,
    labelled: !!(g.getAttribute('aria-label') || g.getAttribute('aria-labelledby')),
  };
}

/** @param {object} h the harness of navigation.mjs */
export async function segmentedFlows(h) {
  const { openTab, openPlusTab, sleep, expect, shot } = h;
  const go = (tab, p) => tab.run(async (p) => { (await import('/src/lib/navigation.svelte.js')).openOver(p); return 1; }, p);
  /** Waits for the group, then chooses `choose` in it (the mock-up's state) and reads it. */
  const measure = async (tab, texts, choose) => {
    for (let i = 0; i < 60 && !(await tab.run(readGroup, texts)); i++) await sleep(150);
    if (choose) {
      await tab.run((texts, choose) => {
        const norm = (s) => s.replace(/[\s  ]+/g, ' ').trim();
        const g = [...document.querySelectorAll('[role=radiogroup]')].find((n) => n.getClientRects().length && texts.every((t) => [...n.querySelectorAll('[role=radio]')].some((b) => norm(b.textContent ?? '') === t)));
        [...(g?.querySelectorAll('[role=radio]') ?? [])].find((b) => norm(b.textContent ?? '') === choose)?.click();
        return 1;
      }, texts, choose);
      await sleep(500);
    }
    return (await tab.run(readGroup, texts)) ?? { missing: true };
  };
  const units = ['Métrique', 'Impérial', 'Personnalisé'];
  const delay = ['2 semaines', '30 jours', '60 jours'];
  const forms = { height: 42, radius: '20px', outline: '1px rgb(117, 120, 124)', separator: '1px rgb(117, 120, 124)', chosenBackground: 'rgb(212, 226, 242)', chosenText: 'rgb(31, 33, 36)', chosenWeight: '600', fontSize: '14px', check: 16, labelled: true };
  // « Ce lest était »: the rail of the mock-ups on every device (detail3-android, edition-equipement-plus-android,
  // detail-ordinateurs-android, bureau-carnet-onglet-equipement): a 48 px track #EBEAE5 with 4 px padding and 24 px corners,
  // a 40 px #114477 pill with 20 px corners under the chosen label, labels 14 px 500, white on the pill, ink on the track,
  // no outline, separators or check. Full width on a phone, 360 wide from 600 px up.
  const weight = ['Trop léger', 'Juste', 'Trop lourd'];
  const rail = { height: 48, radius: '24px', outline: 'none', separator: 'none', background: 'rgb(235, 234, 229)', padding: '4px', pill: 'rgb(17, 68, 119)', pillRadius: '20px', pillHeight: 40, pillOnChosen: true, chosenBackground: 'rgba(0, 0, 0, 0)', chosenText: 'rgb(255, 255, 255)', chosenWeight: '500', restBackground: 'rgba(0, 0, 0, 0)', restText: 'rgb(31, 33, 36)', restWeight: '500', fontSize: '14px', check: 0, labelled: true };
  const railPhone = { ...rail, fill: true };
  const railWide = { ...rail, width: 360 };
  /** The weight's choice in « Modifier la plongée » of the first dive (Benthic+), read with its width. */
  const weightGroup = async (tab) => {
    const id = await tab.run(async () => {
      const { logbook } = await import('/src/lib/logbook.svelte.js');
      for (let i = 0; i < 60 && !logbook.dives?.length; i++) await new Promise((r) => setTimeout(r, 150));
      return logbook.dives[0].id;
    });
    await go(tab, `/dives/${id}/edit`);
    await sleep(400);
    return measure(tab, weight, 'Juste');
  };
  /** « Mes sites / Carte mondiale » on iOS: the segmented control at the one iOS size, « Carte mondiale » in the shared sites' colour. */
  const iosSites = { height: 31, radius: '9px', outline: 'none', chosenBackground: 'rgb(255, 255, 255)', chosenText: 'rgb(14, 110, 107)', chosenWeight: '600', chosenRadius: '7px 7px', fontSize: '13px', check: 0, labelled: true };
  const sites = (tab) => tab.run(async () => { await (await import('/src/lib/navigation.svelte.js')).goToSection('sites'); return 1; });

  // Android phone: the unit system (outlined) and « Délai par défaut » (outlined).
  {
    const tab = await openTab(390, 844, true, false, false, { theme: 'md' });
    await go(tab, '/settings/units');
    expect('Android phone, Unités: the outlined group of the forms (one segmented look, no connected group)', forms, await measure(tab, units, 'Personnalisé'));
    if (process.env.BC_SHOTS) await shot(tab, 'segmented-phone-units');
    await go(tab, '/settings/notifications');
    expect('Android phone, Notifications: the outlined group of reglages-notifications-android', forms, await measure(tab, delay, '30 jours'));
    await tab.send('Page.close').catch(() => {});
    tab.ws.close();
  }
  // Android tablet: the same two, in the Account view's detail pane.
  {
    const tab = await openTab(1280, 800, false, false, false, { theme: 'md' });
    await go(tab, '/settings/');
    await sleep(900);
    const detail = (p) => tab.run((p) => { document.querySelector('#view-account').f7View.router.navigate(p, { reloadDetail: true }); return 1; }, p);
    await detail('/settings/units');
    expect('Android tablet, Unités: the outlined group of the forms (one segmented look, no connected group)', forms, await measure(tab, units, 'Personnalisé'));
    await detail('/settings/notifications');
    expect('Android tablet, Notifications: the outlined group of android-tablette-reglages-notifications-paysage', forms, await measure(tab, delay, '30 jours'));
    await tab.send('Page.close').catch(() => {});
    tab.ws.close();
  }
  // iPhone: the iOS segmented control.
  {
    const tab = await openTab(390, 844, true, false, false, { theme: 'ios' });
    await go(tab, '/settings/units');
    expect('iPhone, Unités: the segmented control of ios-reglages-unites', { height: 31, radius: '9px', outline: 'none', chosenBackground: 'rgb(255, 255, 255)', chosenText: 'rgb(0, 0, 0)', chosenWeight: '600', chosenRadius: '7px 7px', fontSize: '13px', check: 0, labelled: true }, await measure(tab, units, 'Impérial'));
    if (process.env.BC_SHOTS) await shot(tab, 'segmented-iphone-units');
    await tab.send('Page.close').catch(() => {});
    tab.ws.close();
  }
  // « Ce lest était » on the Android phone, the iPhone and the Android tablet.
  for (const [device, w, h, mobile, theme] of [['Android phone', 390, 844, true, 'md'], ['iPhone', 390, 844, true, 'ios'], ['Android tablet', 1280, 800, false, 'md']]) {
    const tab = await openPlusTab(w, h, mobile, false, false, { theme });
    expect(`${device}, Modifier la plongée: « Ce lest était » is the rail of the mock-ups`, mobile ? railPhone : railWide, await weightGroup(tab));
    if (process.env.BC_SHOTS) await shot(tab, `segmented-weight-${theme}-${w}`);
    await tab.send('Page.close').catch(() => {});
    tab.ws.close();
  }
  // « Mes sites / Carte mondiale » on iPhone and iPad.
  for (const [device, w, h, mobile] of [['iPhone', 390, 844, true], ['iPad', 1180, 820, false]]) {
    const tab = await openPlusTab(w, h, mobile, false, false, { theme: 'ios' });
    await sites(tab);
    expect(`${device}, Sites: « Mes sites / Carte mondiale » is the iOS segmented control of ios-sites-commun, 31 pt with 13 pt labels`, iosSites, await measure(tab, ['Mes sites', 'Carte mondiale'], 'Carte mondiale'));
    if (process.env.BC_SHOTS) await shot(tab, `segmented-sites-ios-${w}`);
    await tab.send('Page.close').catch(() => {});
    tab.ws.close();
  }
  // The iPhone dive tabs (a tab bar drawn as a segmented control): the one iOS size too.
  {
    const tab = await openTab(390, 844, true, false, false, { theme: 'ios' });
    const id = await tab.run(async () => {
      const { logbook } = await import('/src/lib/logbook.svelte.js');
      for (let i = 0; i < 60 && !logbook.dives?.length; i++) await new Promise((r) => setTimeout(r, 150));
      return logbook.dives[0].id;
    });
    await tab.run((id) => { document.querySelector('#view-logbook').f7View.router.navigate(`/dives/${id}`); return 1; }, id);
    for (let i = 0; i < 60 && !(await tab.run(() => !!document.querySelector('.page-current .bc-dive-detail--segmented'))); i++) await sleep(150);
    expect('iPhone, a dive: the tabs drawn as a segmented control are 31 pt with 13 pt labels', { height: 31, fontSize: '13px' }, await tab.run(() => {
      const g = document.querySelector('.page-current .bc-dive-detail--segmented');
      return { height: Math.round((g?.getBoundingClientRect().height ?? 0) * 2) / 2, fontSize: g?.querySelector('button') ? getComputedStyle(g.querySelector('button')).fontSize : '' };
    }));
    await tab.send('Page.close').catch(() => {});
    tab.ws.close();
  }
  // Desktop: Réglages (« Unités » and « Thème », outlined), the blender, the dive mode, Recto / Verso.
  {
    const tab = await openPlusTab(1440, 900, false, false, true, { theme: 'md' });
    const category = (c) => tab.run((c) => { document.querySelector(`.bc-desktop-settings--category[data-category="${c}"]`)?.click(); return 1; }, c);
    await go(tab, '/settings/');
    await sleep(900);
    await category('units');
    const desktopLook = { height: 42, radius: '20px', outline: '1px rgb(143, 141, 134)', separator: '1px rgb(143, 141, 134)', chosenBackground: 'rgb(212, 226, 242)', chosenText: 'rgb(17, 68, 119)', chosenWeight: '500', fontSize: '15px', check: 18, labelled: true };
    expect('desktop, Réglages › Unités: the desktop look of the outlined group (one segmented look, no connected group)', desktopLook, await measure(tab, units, 'Métrique'));
    await category('display');
    expect('desktop, Réglages › Affichage: « Thème » is the outlined group of bureau-reglages-affichage, not a pill selector', desktopLook, await measure(tab, ['Système', 'Clair', 'Sombre'], 'Système'));
    if (process.env.BC_SHOTS) await shot(tab, 'segmented-desktop-display');
    const id = await tab.run(async () => {
      const { changeProfile } = await import('/src/lib/profile.svelte.js');
      return (await changeProfile((p) => p.saveCertification({ agency: 'PADI', level: 'Open Water', number: 'segmented-1' }))).id;
    });
    await go(tab, `/profile/certs/${id}`);
    expect('desktop, a certification: Recto / Verso as mockups-release/bureau-profil-brevet', { height: 40, chosenBackground: 'rgb(17, 68, 119)', chosenText: 'rgb(255, 255, 255)', chosenWeight: '600', chosenRadius: '20px 6px', restBackground: 'rgb(227, 226, 222)', fontSize: '14px', check: 0, labelled: true }, await measure(tab, ['Recto', 'Verso'], 'Recto'));
    await tab.send('Page.close').catch(() => {});
    tab.ws.close();
  }
  {
    const tab = await openTab(1440, 900, false, false, true, { theme: 'md' });
    for (let i = 0; i < 60 && !(await tab.run(() => !!document.querySelector('.bc-desktop-logbook--row'))); i++) await sleep(150);
    await tab.run(() => { document.querySelector('.bc-desktop-logbook--row')?.click(); return 1; });
    await sleep(1200);
    // The Gaz tab (clicked again until its dive mode shows: the detail may still be loading).
    for (let i = 0; i < 20 && !(await tab.run(readGroup, ['Circuit ouvert', 'Apnée'])); i++) {
      await tab.run(() => { [...document.querySelectorAll('[role=tab]')].find((t) => t.getClientRects().length && /^Gaz/.test(t.textContent?.trim() ?? ''))?.click(); return 1; });
      await sleep(500);
    }
    expect('desktop, the dive detail: the dive mode is the block group of bureau-carnet-onglet-gaz', { height: 40, radius: '20px', outline: '1px rgb(143, 141, 134)', chosenBackground: 'rgb(212, 226, 242)', chosenText: 'rgb(11, 42, 74)', chosenWeight: '600', restBackground: 'rgb(255, 255, 255)', fontSize: '14px', check: 18, labelled: true }, await measure(tab, ['Circuit ouvert', 'Apnée'], 'Circuit ouvert'));
    if (process.env.BC_SHOTS) await shot(tab, 'segmented-desktop-dive-mode');
    // Outils (its entry in the navigation), then the blender in its pane.
    await tab.run(() => { [...document.querySelectorAll('a, button, [role=button], li, .tab-link')].find((el) => el.getClientRects().length && /^Outils$/.test((el.getAttribute('aria-label') || el.textContent || '').trim()))?.click(); return 1; });
    await sleep(1500);
    await tab.run(() => { (document.querySelector('.bc-tools--list [data-tool=blender]') ?? document.querySelector('.bc-tools--content [data-tool=blender]') ?? [...document.querySelectorAll('.bc-desktop-tools--row')].find((r) => /^Mélangeur/.test(r.textContent.trim())))?.click(); return 1; });
    await sleep(1500);
    expect('desktop, Mélangeur: Nitrox / Trimix as bureau-outils-melangeur', { height: 42, radius: '20px', outline: '1px rgb(143, 141, 134)', separator: '1px rgb(143, 141, 134)', chosenBackground: 'rgb(212, 226, 242)', chosenText: 'rgb(17, 68, 119)', chosenWeight: '500', fontSize: '15px', check: 18, labelled: true }, await measure(tab, ['Nitrox', 'Trimix'], 'Trimix'));
    await tab.send('Page.close').catch(() => {});
    tab.ws.close();
  }
  {
    const tab = await openPlusTab(1440, 900, false, false, true, { theme: 'md' });
    for (let i = 0; i < 60 && !(await tab.run(() => !!document.querySelector('.bc-desktop-logbook--row'))); i++) await sleep(150);
    await tab.run(() => { document.querySelector('.bc-desktop-logbook--row')?.click(); return 1; });
    await sleep(1200);
    for (let i = 0; i < 20 && !(await tab.run(readGroup, weight)); i++) {
      await tab.run(() => { [...document.querySelectorAll('[role=tab]')].find((t) => t.getClientRects().length && /^Équipement/.test(t.textContent?.trim() ?? ''))?.click(); return 1; });
      await sleep(500);
    }
    expect('desktop, the dive detail: « Ce lest était » is the rail of bureau-carnet-onglet-equipement', railWide, await measure(tab, weight, 'Juste'));
    await tab.send('Page.close').catch(() => {});
    tab.ws.close();
  }
}
