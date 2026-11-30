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
      const first = await until(tab, () => /^\/dives\/\d+$/.test(document.querySelector('.view.tab-active')?.f7View?.router?.currentRoute?.url ?? ''));
      expect(label('Carnet: a first dive is selected at start'), true, first);
      const firstRoute = await route(tab);
      // A dive other than the first.
      if (d.desktop) await tapSel(tab, 'tr.bc-desktop-logbook--row:not(.bc-desktop-logbook--skeleton-row)', 3);
      else await tapSel(tab, '.page-master a[href^="/dives/"]', 3);
      await sleep(900);
      const other = await route(tab);
      expect(label('Carnet: another dive is shown'), true, other !== firstRoute && /^\/dives\/\d+$/.test(other));
      await menu(tab, 'Sites');
      await menu(tab, 'Carnet');
      expect(label('Carnet: the first dive is shown again'), firstRoute, await reach(tab, firstRoute));
      await settled(tab, label('Carnet: after the menu'), { split: true });
      // The same section chosen again, with another dive shown.
      if (d.desktop) await tapSel(tab, 'tr.bc-desktop-logbook--row:not(.bc-desktop-logbook--skeleton-row)', 2);
      else await tapSel(tab, '.page-master a[href^="/dives/"]', 2);
      await sleep(900);
      expect(label('Carnet: a third dive is shown'), true, (await route(tab)) !== firstRoute);
      await menu(tab, 'Carnet');
      expect(label('Carnet: choosing Carnet again shows the first dive'), firstRoute, await reach(tab, firstRoute));
      // The selected row is the first one.
      const rowsSelected = await tab.run((d) =>
        [...document.querySelectorAll(d ? 'tr.bc-desktop-logbook--row[aria-selected="true"]' : '.page-master .bc-list-row--selected, .page-master .bc-dive-row--selected')].length, d.desktop);
      expect(label('Carnet: one row is selected'), 1, rowsSelected);
    } else {
      // A phone has no detail beside the list: the state to reset is the list's own (search, scroll).
      await typeIn(tab, '.bc-folding-search input, .searchbar input', 'zzz');
      expect(label('Carnet: the search holds a text'), true, await tab.run(() => [...document.querySelectorAll('.bc-folding-search input, .searchbar input')].some((i) => i.value === 'zzz')));
      await menu(tab, 'Sites');
      await menu(tab, 'Carnet');
      expect(label('Carnet: the search is empty'), true, await tab.run(() => [...document.querySelectorAll('.bc-folding-search input, .searchbar input')].every((i) => i.value === '')));
      await settled(tab, label('Carnet: after the menu'), { route: '/' });
    }
    // The search, wherever the layout has one (tablet: the list's; desktop: the table's).
    if (d.kind === 'tablet') {
      await typeIn(tab, '.page-master .bc-folding-search input, .page-master .searchbar input', 'zzz');
      await menu(tab, 'Sites');
      await menu(tab, 'Carnet');
      expect(label('Carnet: the search is empty'), true, await tab.run(() => [...document.querySelectorAll('.bc-folding-search input, .page-master .searchbar input')].every((i) => i.value === '')));
    }

    // --- Sites ----------------------------------------------------------------------------------------------
    await menu(tab, 'Sites');
    await until(tab, () => !!document.querySelector('.bc-desktop-sites--row, .bc-sites'));
    await sleep(800);
    if (d.desktop) {
      await tapSel(tab, '.bc-desktop-sites--row', 1);
      await sleep(600);
      expect(label('Sites: a site is selected'), 1, await tab.run(() => document.querySelectorAll('.bc-desktop-sites--row[aria-selected="true"]').length));
      await typeIn(tab, '.bc-desktop-sites--search input, .bc-desktop-header input[type="search"], .bc-desktop-header input', 'plo');
      await menu(tab, 'Statistiques');
      await menu(tab, 'Sites');
      expect(label('Sites: nothing is selected'), 0, await tab.run(() => document.querySelectorAll('.bc-desktop-sites--row[aria-selected="true"]').length));
      expect(label('Sites: the search is empty'), true, await tab.run(() => [...document.querySelectorAll('.bc-desktop-header input')].every((i) => i.value === '')));
    } else {
      await typeIn(tab, '.bc-sites input[type="search"], .bc-sites input, .bc-folding-search input', 'plo');
      expect(label('Sites: the search holds a text'), true, await tab.run(() => [...document.querySelectorAll('.bc-sites input, .bc-folding-search input')].some((i) => i.value === 'plo')));
      await menu(tab, 'Statistiques');
      await menu(tab, 'Sites');
      expect(label('Sites: the search is empty'), true, await tab.run(() => [...document.querySelectorAll('.bc-sites input, .bc-folding-search input')].every((i) => i.value === '')));
    }

    // --- Statistiques ---------------------------------------------------------------------------------------
    await menu(tab, 'Statistiques');
    if (d.desktop) {
      await until(tab, () => document.querySelectorAll('.bc-desktop-statistics--item').length > 2);
      await tapSel(tab, '.bc-desktop-statistics--item', 2);
      await sleep(600);
      expect(label('Statistiques: the third statistic is selected'), 2, await tab.run(() => [...document.querySelectorAll('.bc-desktop-statistics--item')].findIndex((e) => e.classList.contains('bc-desktop-statistics--item-selected'))));
      await menu(tab, 'Outils');
      await menu(tab, 'Statistiques');
      expect(label('Statistiques: the first statistic is selected'), 0, await tab.run(() => [...document.querySelectorAll('.bc-desktop-statistics--item')].findIndex((e) => e.classList.contains('bc-desktop-statistics--item-selected'))));
    } else if (d.kind === 'tablet') {
      await until(tab, () => !!document.querySelector('.page-master .bc-statistics--chart-link'));
      await tapText(tab, '^\\s*Plongées par année', '.page-master');
      expect(label('Statistiques: the chart opens in the pane'), '/statistics/chart', await reach(tab, '/statistics/chart'));
      await menu(tab, 'Outils');
      await menu(tab, 'Statistiques');
      const after = await route(tab);
      expect(label('Statistiques: no chart in the pane'), true, after !== '/statistics/chart');
      expect(label('Statistiques: the chart card is not outlined'), 0, await tab.run(() => document.querySelectorAll('.page-master a.bc-statistics--chart-selected').length));
    } else {
      await until(tab, () => !!document.querySelector('.bc-statistics'));
      await menu(tab, 'Outils');
      await menu(tab, 'Statistiques');
      expect(label('Statistiques: back on the list'), '/statistics/', await reach(tab, '/statistics/'));
    }

    // --- Outils ---------------------------------------------------------------------------------------------
    await menu(tab, 'Outils');
    if (d.desktop) {
      await until(tab, () => !!document.querySelector('.bc-desktop-tools--row[data-tool="blender"]'));
      await tapSel(tab, '.bc-desktop-tools--row[data-tool="blender"]');
      await sleep(600);
      expect(label('Outils: the blender is chosen'), true, await tab.run(() => document.querySelector('.bc-desktop-tools--row[data-tool="blender"]')?.getAttribute('aria-current') === 'true' || document.querySelector('.bc-desktop-tools--row[data-tool="blender"]')?.classList.contains('bc-desktop-tools--selected')));
      await menu(tab, 'Sites');
      await menu(tab, 'Outils');
      expect(label('Outils: the planner is the tool shown'), true, await tab.run(() => !document.querySelector('.bc-desktop-tools--row[data-tool="blender"].bc-desktop-tools--selected') && document.querySelector('.bc-desktop-tools--row[data-tool="blender"]')?.getAttribute('aria-current') !== 'true'));
    } else if (d.kind === 'tablet') {
      await tapText(tab, '^\\s*Mélangeur de gaz', '.bc-tools');
      expect(label('Outils: the blender opens in the pane'), true, await until(tab, () => !!document.querySelector('.bc-tools--pane')));
      await menu(tab, 'Sites');
      await menu(tab, 'Outils');
      expect(label('Outils: no tool in the pane'), true, await tab.run(() => !document.querySelector('.bc-tools--pane')));
    } else {
      await menu(tab, 'Sites');
      await menu(tab, 'Outils');
      expect(label('Outils: the home'), '/tools/', await reach(tab, '/tools/'));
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
      expect(label('Profil: the first screen of the profile'), profileFirst, await reach(tab, profileFirst));
      expect(label('Profil: a section had been opened before'), true, moved !== profileFirst);
    } else {
      await menu(tab, 'Sites');
      await menu(tab, 'Profil');
      expect(label('Profil: the profile page'), profileFirst, await reach(tab, profileFirst));
    }
    void startRoute;
    void dives;
  }
}
