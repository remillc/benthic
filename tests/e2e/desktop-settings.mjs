// SPDX-License-Identifier: GPL-2.0
// Réglages as the mock-ups draw it, run by tests/e2e/navigation.mjs (`--desktop-settings-only`):
//   - the desktop menu (bureau-reglages*, tasks 2026-11-30-461 and 462): three groups with their headings, in order, each
//     on a white card; every row has its summary under its name, both on one line; 340 px wide, rows 56 px high, no scroll
//     bar at 1440x864 (the default window, its title bar taken) and 1400x900; a summary follows the settings (Unités to
//     Impérial); each row opens its page (Outils: Type d’eau and Altitude only; Profil et décompression ends with
//     « Attente avant l’avion »; Gaz et recycleur: Pressions partielles then Recycleur); « Ordinateurs du carnet » opens its
//     page in the pane, a computer opens « Modifier l’ordinateur »; the search finds the flight wait under its new section;
//     « Contraste élevé » is a segmented button, « Système » first;
//   - the Mac's settings window (bureau-reglages-macos): its compact sidebar, rows 40 px, 11 px summaries;
//   - the altitude of Outils (Christian, 30 November 2026): no list, no unit menu; its unit follows Unités (m, then ft);
//   - the tablet's Réglages list (1280x800 and 1024x768): every name and summary on one line.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function desktopSettingsFlows(h) {
  const { openTab, openPlusTab, sleep } = h;
  /** The harness's expect compares each key with ===: arrays and objects are compared as JSON here. */
  const json = (v) => (v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, JSON.stringify(x)])) : { value: JSON.stringify(v) });
  const expect = (label, want, got) => h.expect(label, json(want), json(got ?? (want && typeof want === 'object' ? {} : got)));
  const go = (tab, p) => tab.run(async (p) => { (await import('/src/lib/navigation.svelte.js')).openOver(p); return 1; }, p);
  const until = async (t, check, arg) => {
    for (let i = 0; i < 80; i++) {
      if (await t.run(check, arg).catch(() => false)) return true;
      await sleep(100);
    }
    return false;
  };
  const category = (tab, c) => tab.run((c) => { /** @type {HTMLElement|null} */ (document.querySelector(`.page-current .bc-desktop-settings--category[data-category="${c}"]`))?.click(); return 1; }, c);

  /** The menu as drawn: headings, rows (name, summary, one line each), sizes. */
  const readMenu = () => {
    const nav = document.querySelector('.page-current .bc-desktop-settings--categories');
    if (!nav) return null;
    const oneLine = (el) => !!el && el.scrollWidth <= el.clientWidth + 0.5 && el.getClientRects().length === 1 && el.getBoundingClientRect().height < 1.6 * parseFloat(getComputedStyle(el).fontSize);
    const groups = [...nav.querySelectorAll('.bc-desktop-settings--menu-heading')].map((h) => ({
      heading: h.textContent.trim(),
      card: getComputedStyle(h.nextElementSibling).backgroundColor,
      rows: [...h.nextElementSibling.querySelectorAll('.bc-desktop-settings--category')].map((b) => b.dataset.category),
    }));
    const rows = [...nav.querySelectorAll('.bc-desktop-settings--category')];
    return {
      groups,
      width: Math.round(nav.getBoundingClientRect().width),
      scrolls: nav.scrollHeight > nav.clientHeight + 1,
      minHeight: Math.min(...rows.map((r) => Math.round(r.getBoundingClientRect().height))),
      everySummary: rows.every((r) => !!r.querySelector('.bc-desktop-settings--category-summary')?.textContent.trim()),
      oneLine: rows.filter((r) => !oneLine(r.querySelector('.bc-desktop-settings--category-name')) || !oneLine(r.querySelector('.bc-desktop-settings--category-summary'))).map((r) => r.textContent.trim()),
      summarySize: getComputedStyle(rows[0].querySelector('.bc-desktop-settings--category-summary')).fontSize,
      selected: rows.filter((r) => r.getAttribute('aria-current') === 'page').map((r) => [r.dataset.category, getComputedStyle(r).backgroundColor]),
    };
  };
  const MENU = [
    { heading: 'Général', card: 'rgb(255, 255, 255)', rows: ['display', 'notifications', 'language', 'units'] },
    { heading: 'Plongée', card: 'rgb(255, 255, 255)', rows: ['logbook', 'equipment', 'decompression', 'gases', 'tools'] },
    { heading: 'Appareils et données', card: 'rgb(255, 255, 255)', rows: ['devices', 'advanced'] },
  ];
  /** The pane: its title and the titles of its groups, the labels of its rows. */
  const readPane = () => {
    const pane = document.querySelector('.page-current .bc-desktop-settings--pane');
    return {
      title: pane?.querySelector('.bc-desktop-settings--pane-title')?.textContent.trim() ?? '',
      groups: [...(pane?.querySelectorAll('.bc-desktop-settings--heading') ?? [])].map((h) => h.textContent.trim()),
      rows: [...(pane?.querySelectorAll('.bc-desktop-settings--label') ?? [])].map((l) => l.textContent.trim()),
    };
  };

  for (const [w, hgt, label] of [[1440, 864, 'the default window (1440x900, its title bar taken)'], [1400, 900, '1400x900']]) {
    console.log(`Desktop ${w}x${hgt}: the Réglages menu`);
    const tab = await openPlusTab(w, hgt, false, false, true, { theme: 'md', scale: 1 });
    try {
      await go(tab, '/settings/');
      await until(tab, () => !!document.querySelector('.page-current .bc-desktop-settings--category'));
      await sleep(600);
      const menu = await tab.run(readMenu);
      expect(`desktop ${label}: the menu is grouped as bureau-reglages* draws it`, MENU, menu?.groups);
      expect(`desktop ${label}: 340 px, rows at least 56 px, a summary under every name, each on one line, no scroll bar`, { width: 340, minHeight: 56, everySummary: true, oneLine: [], scrolls: false, summarySize: '13px' }, {
        width: menu?.width, minHeight: menu?.minHeight, everySummary: menu?.everySummary, oneLine: menu?.oneLine, scrolls: menu?.scrolls, summarySize: menu?.summarySize,
      });
      if (w !== 1440) continue;
      // Each row opens its page.
      const pages = {};
      for (const c of MENU.flatMap((g) => g.rows)) {
        await category(tab, c);
        await sleep(350);
        pages[c] = await tab.run(readPane);
      }
      expect('desktop: the selected row is pale blue across the card', [['advanced', 'rgb(212, 226, 242)']], (await tab.run(readMenu))?.selected);
      expect('desktop: each row opens its page, titled with its name', {
        display: 'Affichage', notifications: 'Notifications', language: 'Langue et formats', units: 'Unités', logbook: 'Carnet', equipment: 'Équipement',
        decompression: 'Profil et décompression', gases: 'Gaz et recycleur', tools: 'Outils', devices: 'Ordinateurs et téléchargement', advanced: 'Avancé',
      }, Object.fromEntries(Object.entries(pages).map(([c, p]) => [c, p.title])));
      expect('desktop: Outils holds Type d’eau and Altitude only (task 461)', { groups: ['Valeurs de départ'], rows: ['Type d’eau', 'Altitude'] }, { groups: pages.tools.groups, rows: pages.tools.rows });
      expect('desktop: Profil et décompression ends with « Attente avant l’avion »', ['Décompression', 'Gaz narcotiques', 'Attente avant l’avion'], pages.decompression.groups);
      expect('desktop: Gaz et recycleur is one page, Pressions partielles then Recycleur', ['Pressions partielles', 'Recycleur'], pages.gases.groups);
      expect('desktop: Affichage › Apparence: Thème, Taille du texte, Contraste élevé', ['Thème', 'Taille du texte', 'Contraste élevé'], pages.display.rows.slice(0, 3));
      // « Contraste élevé »: Système first; Activé turns high contrast on.
      await category(tab, 'display');
      await sleep(300);
      const contrast = await tab.run(() => {
        const g = [...document.querySelectorAll('.page-current [role="radiogroup"]')].find((n) => n.getAttribute('aria-label') === 'Contraste élevé');
        return [...(g?.querySelectorAll('[role="radio"]') ?? [])].map((b) => b.textContent.trim());
      });
      expect('desktop: « Contraste élevé » is a segmented button, « Système » first', ['Système', 'Désactivé', 'Activé'], contrast);
      await tab.run(() => { [...document.querySelectorAll('.page-current [role="radiogroup"][aria-label="Contraste élevé"] [role="radio"]')].find((b) => b.textContent.trim() === 'Activé')?.click(); return 1; });
      await sleep(300);
      expect('desktop: « Activé » turns high contrast on, « Système » gives it back to the system', [true, false], [
        await tab.run(() => document.documentElement.classList.contains('bc-high-contrast')),
        await tab.run(async () => {
          [...document.querySelectorAll('.page-current [role="radiogroup"][aria-label="Contraste élevé"] [role="radio"]')].find((b) => b.textContent.trim() === 'Système')?.click();
          await new Promise((r) => setTimeout(r, 300));
          return document.documentElement.classList.contains('bc-high-contrast');
        }),
      ]);
      // The altitude: no list and no unit menu, the unit of Unités.
      await category(tab, 'tools');
      await sleep(300);
      const altitude = () => tab.run(() => {
        const row = [...document.querySelectorAll('.page-current .bc-desktop-settings--row')].find((r) => r.querySelector('.bc-desktop-settings--label')?.textContent.trim() === 'Altitude');
        return {
          menus: row ? row.querySelectorAll('[aria-haspopup], select, [role="combobox"], [role="listbox"], .bc-number-combo').length : -1,
          unit: row?.querySelector('.bc-altitude-input--unit')?.textContent.trim() ?? '',
          value: /** @type {HTMLInputElement|null} */ (row?.querySelector('input'))?.value ?? '',
        };
      });
      await tab.run(() => {
        const input = /** @type {HTMLInputElement} */ (document.querySelector('.page-current .bc-altitude-input--number'));
        input.focus();
        input.value = '300';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.blur();
        return 1;
      });
      await sleep(300);
      expect('desktop, Outils › Altitude: typed in metres, no menu', { menus: 0, unit: 'm', value: '300' }, await altitude());
      // Unités › Impérial: the summary of Unités changes, the altitude turns to feet.
      const unitsSummary = () => tab.run(() => document.querySelector('.page-current .bc-desktop-settings--category[data-category="units"] .bc-desktop-settings--category-summary')?.textContent.trim() ?? '');
      const before = await unitsSummary();
      await category(tab, 'units');
      await sleep(300);
      await tab.run(() => { [...document.querySelectorAll('.page-current [role="radiogroup"] [role="radio"]')].find((b) => b.textContent.trim() === 'Impérial')?.click(); return 1; });
      await until(tab, () => /Impérial/.test(document.querySelector('.page-current .bc-desktop-settings--category[data-category="units"] .bc-desktop-settings--category-summary')?.textContent ?? ''));
      const after = await unitsSummary();
      expect('desktop: the summary of Unités follows the settings (Métrique, then Impérial)', [true, true], [/^Métrique/.test(before), /^Impérial/.test(after)]);
      await category(tab, 'tools');
      await sleep(300);
      expect('desktop, Outils › Altitude: in feet once Unités is Impérial, 300 m = 984 ft, still no menu', { menus: 0, unit: 'pi', value: '984' }, await altitude());
      const imperial = await tab.run(readMenu);
      expect('desktop: with Impérial, every name and summary still on one line', [], imperial?.oneLine);
      await category(tab, 'units');
      await sleep(300);
      await tab.run(() => { [...document.querySelectorAll('.page-current [role="radiogroup"] [role="radio"]')].find((b) => b.textContent.trim() === 'Métrique')?.click(); return 1; });
      await sleep(500);
      // The search finds the flight wait under its new section.
      const found = await tab.run(async () => {
        const input = /** @type {HTMLInputElement} */ (document.querySelector('.page-current .bc-desktop-settings--search input'));
        input.value = 'attente';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((r) => setTimeout(r, 400));
        const rows = [...document.querySelectorAll('.page-current .bc-desktop-settings--pane .bc-desktop-settings--row')].map((r) => [r.querySelector('.bc-desktop-settings--label')?.textContent.trim(), r.querySelector('.bc-desktop-settings--helper')?.textContent.trim().split(' · ')[0]]);
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return rows.find((r) => r[0] === 'Durée de l’attente');
      });
      expect('desktop: the search finds « Durée de l’attente » under Profil et décompression', ['Durée de l’attente', 'Profil et décompression'], found);
      // Ordinateurs du carnet: its page in the pane, then a computer opens Modifier l’ordinateur.
      await category(tab, 'devices');
      await sleep(300);
      await tab.run(() => { /** @type {HTMLElement|null} */ (document.querySelector('.page-current .bc-desktop-settings--row-button[aria-label="Ordinateurs du carnet"]'))?.click(); return 1; });
      await until(tab, () => !!document.querySelector('.page-current .bc-logbook-computers--desk .bc-logbook-computers--row'));
      const sub = await tab.run(() => ({
        back: document.querySelector('.page-current .bc-desktop-settings--back')?.textContent.trim(),
        title: document.querySelector('.page-current .bc-desktop-settings--pane-title')?.textContent.trim(),
        menu: !!document.querySelector('.page-current .bc-desktop-settings--category[data-category="devices"][aria-current="page"]'),
        rows: document.querySelectorAll('.page-current .bc-logbook-computers--desk .bc-logbook-computers--row').length > 0,
      }));
      expect('desktop: « Ordinateurs du carnet » opens its page in the pane, the menu beside it', { back: 'Ordinateurs et téléchargement', title: 'Ordinateurs du carnet', menu: true, rows: true }, sub);
      await tab.run(() => { /** @type {HTMLElement|null} */ (document.querySelector('.page-current .bc-logbook-computers--desk .bc-logbook-computers--row'))?.click(); return 1; });
      const edit = await until(tab, () => !!document.querySelector('.page-current .bc-logbook-computer--sheet[role="dialog"]'));
      expect('desktop: a computer of that page opens « Modifier l’ordinateur »', true, edit);
    } finally {
      await tab.send('Page.close').catch(() => {});
      tab.ws.close();
    }
  }

  console.log('macOS settings window, 980x680: the compact sidebar');
  {
    const tab = await openTab(980, 680, false, false, true, { theme: 'md', scale: 1, platform: 'darwin', query: 'settings-window' });
    try {
      await until(tab, () => !!document.querySelector('.page-current .bc-desktop-settings--category'));
      await sleep(600);
      const menu = await tab.run(readMenu);
      expect('macOS: the same groups in the compact sidebar (bureau-reglages-macos)', MENU.map((g) => ({ ...g, card: 'rgb(255, 255, 255)' })), menu?.groups);
      expect('macOS: 268 px (every name and summary on one line), rows at least 40 px, 11 px summaries', { width: 268, oneLine: [], minHeight: 40, summarySize: '11px', everySummary: true }, { width: menu?.width, oneLine: menu?.oneLine, minHeight: menu?.minHeight, summarySize: menu?.summarySize, everySummary: menu?.everySummary });
    } finally {
      await tab.send('Page.close').catch(() => {});
      tab.ws.close();
    }
  }

  for (const [w, hgt] of [[1280, 800], [1024, 768]]) {
    console.log(`Tablet ${w}x${hgt}: the Réglages list`);
    const tab = await openTab(w, hgt, false);
    try {
      await go(tab, '/settings/');
      await until(tab, () => !!document.querySelector('.bc-settings .bc-settings--overview-row'));
      await sleep(800);
      const lines = await tab.run(() => {
        const page = [...document.querySelectorAll('.bc-settings')].find((p) => p.querySelector('.bc-settings--overview-row') && p.getClientRects().length);
        const oneLine = (el) => !!el && el.scrollWidth <= el.clientWidth + 0.5 && el.getClientRects().length === 1 && el.getBoundingClientRect().height < 1.6 * parseFloat(getComputedStyle(el).lineHeight === 'normal' ? getComputedStyle(el).fontSize : getComputedStyle(el).lineHeight);
        const rows = [...(page?.querySelectorAll('.bc-settings--overview-row') ?? [])];
        return {
          rows: rows.length,
          wrapped: rows.filter((r) => [...r.querySelectorAll('.bc-settings--label, .bc-settings--overview-summary')].some((el) => !oneLine(el))).map((r) => r.textContent.trim()),
        };
      });
      expect(`tablet ${w}x${hgt}: every Réglages row's name and summary on one line`, { rows: 11, wrapped: [] }, lines);
    } finally {
      await tab.send('Page.close').catch(() => {});
      tab.ws.close();
    }
  }

  console.log('Phone, 390x844: Réglages › Outils › Altitude');
  {
    const tab = await openTab(390, 844, true, false, false, { theme: 'md' });
    try {
      await go(tab, '/settings/tools');
      await until(tab, () => !!document.querySelector('.page-current .bc-altitude-input--number'));
      await sleep(500);
      const read = () => tab.run(() => {
        const row = document.querySelector('.page-current .bc-altitude-input')?.closest('.bc-settings--row');
        return {
          menus: row ? row.querySelectorAll('[aria-haspopup], select, [role="combobox"], [role="listbox"]').length : -1,
          unit: document.querySelector('.page-current .bc-altitude-input--unit')?.textContent.trim() ?? '',
          groups: [...document.querySelectorAll('.page-current .bc-settings--label')].map((l) => l.textContent.trim()),
        };
      });
      const r = await read();
      expect('phone, Outils: Type d’eau and Altitude only, the altitude with its unit and no menu', { menus: 0, groups: ['Type d’eau', 'Altitude'] }, { menus: r.menus, groups: r.groups });
      expect('phone, Outils › Altitude: the unit of Unités', true, r.unit === 'm' || r.unit === 'pi');
    } finally {
      await tab.send('Page.close').catch(() => {});
      tab.ws.close();
    }
  }
}
