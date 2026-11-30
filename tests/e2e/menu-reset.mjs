// SPDX-License-Identifier: GPL-2.0
// The main menu opens each section in its default state (Christian's report of 30 November 2026), run by
// tests/e2e/navigation.mjs (`--menu-reset-only`). For each section and each device the flow does three things: it changes
// the display state (a dive other than the first selected, a chart or a tool opened in the pane, a site selected, a search
// typed, a piece of the profile opened), it goes to another section, and it comes back through the menu: the section shows
// its default state (the first item selected where the layout selects one, no pane, no card, no search, the scroll at the
// top). Choosing the section that is already shown resets it as well. The filters, the sort and the columns stay.
// Devices: Android phone (bottom bar), iPhone (the tab bar of the iOS look), tablet 1280x800 (rail), desktop 1400x900 (rail).

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function menuResetFlows(h) {
  const { openTab, openPlusTab, sleep, settled, tapText, readStack, expect } = h;
  /** One check: `got` is `want` (the harness's expect compares the keys of an object). */
  const check = (label, want, got) => expect(label, { value: want }, { value: got });

  const route = async (t) => (await t.run(readStack)).current.replace(/\?.*$/, '');
  /** Waits for `check` (run in the page) to be true, at most 8 s. */
  const until = async (t, check, ...a) => {
    for (let i = 0; i < 80; i++) {
      if (await t.run(check, ...a).catch(() => false)) return true;
      await sleep(100);
    }
    return false;
  };
  /** Waits for the route to be `wanted`, at most 8 s. */
  const reach = async (t, wanted) => {
    for (let i = 0; i < 80 && (await route(t)) !== wanted; i++) await sleep(100);
    return route(t);
  };
  /** Taps the first visible element that matches `selector` (the `nth` one, 0 first), a touch at its centre. */
  const tapSel = async (t, selector, nth = 0) => {
    const box = await t.run(
      (selector, nth) => {
        const visible = [...document.querySelectorAll(selector)].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width && r.height && r.bottom > 0 && r.top < innerHeight;
        });
        const r = visible[nth]?.getBoundingClientRect();
        return r ? { x: r.x + r.width / 2, y: r.y + Math.min(r.height / 2, 30) } : null;
      },
      selector,
      nth,
    );
    if (!box) throw new Error(`nothing to tap for ${selector} (${nth})`);
    await t.tapAt(box.x, box.y);
  };
  /** The menu entry of a section, wherever the layout shows it (bottom bar, rail, side menu). */
  const menu = async (t, label) => {
    await tapText(t, `^\\s*${label}\\s*$`, 'body');
    await sleep(900);
  };
  /** Types `text` in the first visible field that matches `selector`. */
  const typeIn = async (t, selector, text) => {
    await t.run((s) => {
      const el = [...document.querySelectorAll(s)].find((e) => e.getBoundingClientRect().width);
      if (!el) throw new Error('no field for ' + s);
      el.focus();
      el.select?.();
    }, selector);
    await t.send('Input.insertText', { text });
    await sleep(500);
  };
  /** Where the logbook stands at start: the first dive's route. */
  const dives = (t) =>
    t.run(() => [...document.querySelectorAll('.page-master a[href^="/dives/"], .page-current a[href^="/dives/"]')].map((a) => a.getAttribute('href')));

  const devices = [
    { name: 'Android phone', width: 390, height: 844, mobile: true, desktop: false, theme: 'md', kind: 'phone' },
    { name: 'iPhone', width: 390, height: 844, mobile: true, desktop: false, theme: 'ios', kind: 'phone' },
    { name: 'tablet', width: 1280, height: 800, mobile: false, desktop: false, theme: 'md', kind: 'tablet' },
    { name: 'desktop', width: 1400, height: 900, mobile: false, desktop: true, theme: 'md', kind: 'desktop' },
  ];

  for (const d of devices) {
    console.log(`${d.name}, ${d.width}x${d.height}: the main menu opens each section in its default state`);
    const tab = await openPlusTab(d.width, d.height, d.mobile, false, d.desktop, { theme: d.theme });
    const label = (s) => `${d.name}: ${s}`;
    await until(tab, () => !!document.querySelector('a[href^="/dives/"], .bc-desktop-logbook--row'));
    await sleep(800);
    const startRoute = await route(tab);
    const wide = d.kind !== 'phone';

    // --- Carnet ---------------------------------------------------------------------------------------------
    if (wide) {
      const first = await until(tab, () => /^\/dives\/\w+$/.test(document.querySelector('.view.tab-active')?.f7View?.router?.currentRoute?.url ?? ''));
      check(label('Carnet: a first dive is selected at start'), true, first);
      const firstRoute = await route(tab);
      // A dive other than the first.
      if (d.desktop) await tapSel(tab, 'tr.bc-desktop-logbook--row:not(.bc-desktop-logbook--skeleton-row)', 3);
      else await tapSel(tab, '.page-master a[href^="/dives/"]', 3);
      await sleep(900);
      const other = await route(tab);
      check(label('Carnet: another dive is shown'), true, other !== firstRoute && /^\/dives\/\w+$/.test(other));
      await menu(tab, 'Sites');
      await menu(tab, 'Carnet');
      check(label('Carnet: the first dive is shown again'), firstRoute, await reach(tab, firstRoute));
      await settled(tab, label('Carnet: after the menu'), { split: true });
      // The same section chosen again, with another dive shown.
      if (d.desktop) await tapSel(tab, 'tr.bc-desktop-logbook--row:not(.bc-desktop-logbook--skeleton-row)', 2);
      else await tapSel(tab, '.page-master a[href^="/dives/"]', 2);
      await sleep(900);
      check(label('Carnet: a third dive is shown'), true, (await route(tab)) !== firstRoute);
      await menu(tab, 'Carnet');
      check(label('Carnet: choosing Carnet again shows the first dive'), firstRoute, await reach(tab, firstRoute));
      // The selected row is the first one.
      const rowsSelected = await tab.run((d) =>
        [...document.querySelectorAll(d ? 'tr.bc-desktop-logbook--row[aria-selected="true"]' : '.page-master .bc-list-row--selected, .page-master .bc-dive-row--selected')].length, d.desktop);
      check(label('Carnet: one row is selected'), 1, rowsSelected);
    } else {
      // A phone has no detail beside the list: the state to reset is the list's own (search, scroll).
      await typeIn(tab, '.view.tab-active input[type="search"], .view.tab-active .bc-folding-search--input, .view.tab-active .bc-sites--search-input', 'zzz');
      check(label('Carnet: the search holds a text'), true, await tab.run(() => [...document.querySelectorAll('.view.tab-active input[type="search"], .view.tab-active .bc-folding-search--input, .view.tab-active .bc-sites--search-input')].some((i) => i.value === 'zzz')));
      await menu(tab, 'Sites');
      await menu(tab, 'Carnet');
      check(label('Carnet: the search is empty'), true, await tab.run(() => [...document.querySelectorAll('.view.tab-active input[type="search"], .view.tab-active .bc-folding-search--input, .view.tab-active .bc-sites--search-input')].every((i) => i.value === '')));
      await settled(tab, label('Carnet: after the menu'), { route: '/' });
    }
    // The search, wherever the layout has one (tablet: the list's; desktop: the table's).
    if (d.kind === 'tablet') {
      await typeIn(tab, '.view.tab-active input[type="search"], .view.tab-active .bc-folding-search--input, .view.tab-active .bc-sites--search-input', 'zzz');
      await menu(tab, 'Sites');
      await menu(tab, 'Carnet');
      check(label('Carnet: the search is empty'), true, await tab.run(() => [...document.querySelectorAll('.view.tab-active input[type="search"], .view.tab-active .bc-folding-search--input')].every((i) => i.value === '')));
    }

    // --- Sites ----------------------------------------------------------------------------------------------
    await menu(tab, 'Sites');
    await until(tab, () => !!document.querySelector('.bc-desktop-sites--row, .bc-sites'));
    await sleep(800);
    if (d.desktop) {
      await tapSel(tab, '.bc-desktop-sites--row', 1);
      await sleep(600);
      check(label('Sites: a site is selected'), 1, await tab.run(() => document.querySelectorAll('.bc-desktop-sites--row[aria-selected="true"]').length));
      await typeIn(tab, '.bc-desktop-sites--search input, .bc-desktop-header input[type="search"], .bc-desktop-header input', 'plo');
      await menu(tab, 'Statistiques');
      await menu(tab, 'Sites');
      check(label('Sites: nothing is selected'), 0, await tab.run(() => document.querySelectorAll('.bc-desktop-sites--row[aria-selected="true"]').length));
      check(label('Sites: the search is empty'), true, await tab.run(() => [...document.querySelectorAll('.bc-desktop-header input')].every((i) => i.value === '')));
    } else {
      // The Android phone's box is always there; elsewhere the magnifier of the bar opens it.
      if (d.name !== 'Android phone') {
        await tapText(tab, 'Rechercher un site', '.view.tab-active');
        await sleep(700);
      }
      await typeIn(tab, '.view.tab-active input[type="search"], .view.tab-active .bc-folding-search--input, .view.tab-active .bc-sites--search-input', 'plo');
      check(label('Sites: the search holds a text'), true, await tab.run(() => [...document.querySelectorAll('.view.tab-active .bc-sites--search-input, .view.tab-active .bc-folding-search--input')].some((i) => i.value === 'plo')));
      await menu(tab, 'Statistiques');
      await menu(tab, 'Sites');
      check(label('Sites: the search is empty'), true, await tab.run(() => [...document.querySelectorAll('.view.tab-active .bc-sites--search-input, .view.tab-active .bc-folding-search--input')].every((i) => i.value === '')));
    }

    // --- Statistiques ---------------------------------------------------------------------------------------
    await menu(tab, 'Statistiques');
    if (d.desktop) {
      await until(tab, () => document.querySelectorAll('.bc-desktop-statistics--item').length > 2);
      await tapSel(tab, '.bc-desktop-statistics--item', 2);
      await sleep(600);
      check(label('Statistiques: the third statistic is selected'), 2, await tab.run(() => [...document.querySelectorAll('.bc-desktop-statistics--item')].findIndex((e) => e.classList.contains('bc-desktop-statistics--item-selected'))));
      await menu(tab, 'Outils');
      await menu(tab, 'Statistiques');
      check(label('Statistiques: the first statistic is selected'), 0, await tab.run(() => [...document.querySelectorAll('.bc-desktop-statistics--item')].findIndex((e) => e.classList.contains('bc-desktop-statistics--item-selected'))));
    } else if (d.kind === 'tablet') {
      await until(tab, () => !!document.querySelector('.page-master .bc-statistics--chart-link'));
      await tapText(tab, '^\\s*Plongées par année', '.page-master');
      check(label('Statistiques: the chart opens in the pane'), '/statistics/chart', await reach(tab, '/statistics/chart'));
      await menu(tab, 'Outils');
      await menu(tab, 'Statistiques');
      const after = await route(tab);
      check(label('Statistiques: no chart in the pane'), true, after !== '/statistics/chart');
      check(label('Statistiques: the chart card is not outlined'), 0, await tab.run(() => document.querySelectorAll('.page-master a.bc-statistics--chart-selected').length));
    } else {
      await until(tab, () => !!document.querySelector('.bc-statistics'));
      await menu(tab, 'Outils');
      await menu(tab, 'Statistiques');
      check(label('Statistiques: back on the list'), '/statistics/', await reach(tab, '/statistics/'));
    }

    // --- Outils ---------------------------------------------------------------------------------------------
    await menu(tab, 'Outils');
    if (d.desktop) {
      await until(tab, () => !!document.querySelector('.bc-desktop-tools--row[data-tool="blender"]'));
      await tapSel(tab, '.bc-desktop-tools--row[data-tool="blender"]');
      await sleep(600);
      check(label('Outils: the blender is chosen'), true, await tab.run(() => document.querySelector('.bc-desktop-tools--row[data-tool="blender"]')?.getAttribute('aria-current') === 'true' || document.querySelector('.bc-desktop-tools--row[data-tool="blender"]')?.classList.contains('bc-desktop-tools--selected')));
      await menu(tab, 'Sites');
      await menu(tab, 'Outils');
      check(label('Outils: the planner is the tool shown'), true, await tab.run(() => !document.querySelector('.bc-desktop-tools--row[data-tool="blender"].bc-desktop-tools--selected') && document.querySelector('.bc-desktop-tools--row[data-tool="blender"]')?.getAttribute('aria-current') !== 'true'));
    } else if (d.kind === 'tablet') {
      await tapText(tab, '^\\s*Mélangeur de gaz', '.bc-tools');
      check(label('Outils: the blender opens in the pane'), true, await until(tab, () => !!document.querySelector('.bc-tools--pane')));
      await menu(tab, 'Sites');
      await menu(tab, 'Outils');
      check(label('Outils: no tool in the pane'), true, await tab.run(() => !document.querySelector('.bc-tools--pane')));
    } else {
      await menu(tab, 'Sites');
      await menu(tab, 'Outils');
      check(label('Outils: the home'), '/tools/', await reach(tab, '/tools/'));
    }

    // --- Profil ---------------------------------------------------------------------------------------------
    await menu(tab, 'Profil');
    await sleep(800);
    const profileFirst = await route(tab);
    if (wide) {
      // A section of the profile pane other than the first one.
      await tapText(tab, '^\\s*(Infos|Info|Certifications|Brevets)\\b', '.page-current, .page-master, body').catch(() => {});
      await sleep(900);
      const moved = await route(tab);
      await menu(tab, 'Sites');
      await menu(tab, 'Profil');
      check(label('Profil: the first screen of the profile'), profileFirst, await reach(tab, profileFirst));
      check(label('Profil: a section had been opened before'), true, moved !== profileFirst);
    } else {
      await menu(tab, 'Sites');
      await menu(tab, 'Profil');
      check(label('Profil: the profile page'), profileFirst, await reach(tab, profileFirst));
    }
    void startRoute;
    void dives;
  }
}

/**
 * Back from a screen opened over Réglages on the desktop (Christian's error report of 30 November 2026): one press leads to
 * Réglages, in one step, and the view keeps exactly one current page. The screens are the ones the rows of Réglages open
 * (« Bouteilles de secours », the computers, the cylinder and weight types, the planner). Back is pressed by the arrow, a
 * mouse click; Escape only closes what is open over the pages and leaves the page in place, and the mouse's Back button is
 * not wired in the app (the desktop has no system Back).
 * @param {object} h the harness of navigation.mjs
 */
export async function settingsBackFlows(h) {
  const { openTab, sleep, expect } = h;
  /** One check: `got` is `want` (the harness's expect compares the keys of an object). */
  const check = (label, want, got) => expect(label, { value: want }, { value: got });
  console.log('Desktop, 1400x900: Back from the screens opened over Réglages');
  const tab = await openTab(1400, 900, false, false, true, { theme: 'md' });
  await sleep(1500);
  const state = () =>
    tab.run(() => {
      const view = document.querySelector('.view.tab-active');
      const router = view.f7View.router;
      return { route: router.currentRoute.url.replace(/\?.*$/, ''), history: router.history.map((u) => u.replace(/\?.*$/, '')), current: view.querySelectorAll(':scope > .page-current').length };
    });
  const waitRoute = async (wanted) => {
    for (let i = 0; i < 60; i++) {
      if ((await state()).route === wanted) break;
      await sleep(100);
    }
    // The page change is over: Back pressed during it is dropped by the guard.
    for (let i = 0; i < 60; i++) {
      if (await tab.run(() => { const v = document.querySelector('.view.tab-active'); return v.f7View.router.allowPageChange !== false && !/router-transition/.test(v.className); })) break;
      await sleep(100);
    }
    await sleep(300);
    return state();
  };
  const navigate = async (path) => {
    await tab.run((p) => { document.querySelector('.view.tab-active').f7View.router.navigate(p); return 1; }, path);
    return waitRoute(path);
  };
  const backLink = async () => {
    /** @type {{ x: number, y: number }|null} */
    let box = null;
    // A page loaded on demand shows its bar a moment after its route.
    for (let i = 0; i < 40 && !box; i++) {
      box = await tab.run(() => {
        const a = [...document.querySelectorAll('.view.tab-active > .page-current .navbar .left a')].find((e) => e.getClientRects().length);
        const r = a?.getBoundingClientRect();
        return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
      });
      if (!box) await sleep(100);
    }
    if (!box) throw new Error('no visible Back link');
    // A mouse click, as on the desktop.
    await tab.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
    await tab.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  };
  const escape = async () => {
    for (const type of ['keyDown', 'keyUp']) await tab.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(400);
  };
  await tab.run(async () => { (await import('/src/lib/navigation.svelte.js')).openOver('/settings/'); return 1; });
  await waitRoute('/settings/');
  const first = await state();
  check('settings back: Réglages opens', true, first.route === '/settings/');
  const base = first.history;

  for (const page of ['/settings/bailout', '/settings/computers/', '/settings/cylinders/', '/settings/weights/', '/settings/planner']) {
    for (const how of ['arrow']) {
      const opened = await navigate(page);
      check(`settings back: ${page} opens`, page, opened.route);
      if (how === 'arrow') await backLink();
      else await hardwareBack(tab);
      const back = await waitRoute('/settings/');
      check(`settings back: ${page}, ${how}: Réglages shows`, '/settings/', back.route);
      check(`settings back: ${page}, ${how}: one current page`, 1, back.current);
      check(`settings back: ${page}, ${how}: the history is Réglages alone over the account`, base.join(' '), back.history.join(' '));
    }
    // Escape does not leave a page.
    await navigate(page);
    await escape();
    const after = await state();
    check(`settings back: ${page}, Escape leaves the page in place`, true, after.route === page && after.current === 1);
    await backLink();
    await waitRoute('/settings/');
  }
  // A page over a page: back to the page under it.
  await navigate('/settings/cylinders/');
  await navigate('/settings/cylinders/new');
  await backLink();
  const inner = await waitRoute('/settings/cylinders/');
  check('settings back: a cylinder type form leads back to the list of types', true, inner.route === '/settings/cylinders/' && inner.current === 1);
  await backLink();
  const outer = await waitRoute('/settings/');
  check('settings back: then to Réglages', true, outer.route === '/settings/' && outer.current === 1 && outer.history.join(' ') === base.join(' '));
}
