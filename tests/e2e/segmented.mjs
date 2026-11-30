// SPDX-License-Identifier: GPL-2.0
// The segmented buttons against their mock-ups, run by tests/e2e/navigation.mjs (`--segmented-only`). One representative
// screen per look of ButtonGroup and per device; the values are the mock-ups' own, measured in Chrome (branch
// fix/segmented-match-mockups, 30 November 2026):
//   connected (Android phone and tablet, desktop): reglages-unites-android, android-tablette-reglages-unites-paysage, bureau-reglages;
//   iOS segmented control: ios-reglages-unites;
//   outlined (the forms): reglages-notifications-android, android-tablette-reglages-notifications-paysage;
//   outlined, desktop look: bureau-reglages-affichage (« Thème »), bureau-outils-melangeur (Nitrox / Trimix);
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
  const connected = { height: 40, radius: '0px', outline: 'none', chosenBackground: 'rgb(31, 33, 36)', chosenText: 'rgb(245, 244, 240)', chosenWeight: '500', chosenRadius: '20px 20px', restBackground: 'rgb(235, 234, 229)', fontSize: '14px', check: 0, labelled: true };
  const forms = { height: 42, radius: '20px', outline: '1px rgb(117, 120, 124)', separator: '1px rgb(117, 120, 124)', chosenBackground: 'rgb(212, 226, 242)', chosenText: 'rgb(31, 33, 36)', chosenWeight: '600', fontSize: '14px', check: 16, labelled: true };

  // Android phone: the unit system (connected) and « Délai par défaut » (outlined).
  {
    const tab = await openTab(390, 844, true, false, false, { theme: 'md' });
    await go(tab, '/settings/units');
    expect('Android phone, Unités: the connected button group of reglages-unites-android', connected, await measure(tab, units, 'Personnalisé'));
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
    expect('Android tablet, Unités: the connected button group of android-tablette-reglages-unites-paysage', connected, await measure(tab, units, 'Personnalisé'));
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
  // Desktop: Réglages (the connected unit system, the outlined « Thème »), the blender, the dive mode, Recto / Verso.
  {
    const tab = await openPlusTab(1440, 900, false, false, true, { theme: 'md' });
    const category = (c) => tab.run((c) => { document.querySelector(`.bc-desktop-settings--category[data-category="${c}"]`)?.click(); return 1; }, c);
    await go(tab, '/settings/');
    await sleep(900);
    await category('units');
    expect('desktop, Réglages › Unités: the connected button group of bureau-reglages', connected, await measure(tab, units, 'Métrique'));
    await category('display');
    const desktopLook = { height: 42, radius: '20px', outline: '1px rgb(143, 141, 134)', separator: '1px rgb(143, 141, 134)', chosenBackground: 'rgb(212, 226, 242)', chosenText: 'rgb(17, 68, 119)', chosenWeight: '500', fontSize: '15px', check: 18, labelled: true };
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
}
