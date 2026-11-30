// SPDX-License-Identifier: GPL-2.0
// The single-choice widget of Settings (« Format de la date », « Format de l’heure »), run by tests/e2e/navigation.mjs
// (`--choice-menu-only`). Mock-ups: reglages2-langue-date-android (phone and tablet: an anchored menu, 280 dp wide,
// 16 dp corners, options 48 dp high, the current one tinted, semibold, with a check; 56 dp with a help line) and
// bureau-reglages-langue (desktop: Système first; drawn there as a pill selector, it is the outlined segmented button of
// bureau-reglages-affichage since Christian's decision of 30 November 2026). With BC_SHOTS=<folder>: a screenshot of each.

/** @param {object} h the harness of navigation.mjs */
export async function choiceMenuFlows(h) {
  const { openTab, closeOtherTabs, sleep, expect, shot } = h;
  for (const [label, width, height, mobile, desktop] of [
    ['Android phone', 390, 844, true, false],
    ['Android tablet', 1280, 800, false, false],
    ['desktop', 1400, 900, false, true],
  ]) {
    const tab = await openTab(width, height, mobile, false, desktop, { theme: 'md' });
    await closeOtherTabs(tab.targetId);
    await sleep(1500);
    await tab.run(async (m) => (await import('/src/lib/navigation.svelte.js')).openOver(m ? '/settings/language' : '/settings/'), mobile);
    await sleep(1500);
    if (!mobile && !desktop) {
      await tab.run(() => document.querySelector('.bc-settings--overview-row[href="/settings/language"]')?.click());
      await sleep(900);
    }
    // The desktop opens on Affichage, the first row of its menu (task 2026-11-30-461): Langue et formats is chosen.
    if (desktop) {
      await tab.run(() => { /** @type {HTMLElement|null} */ (document.querySelector('.bc-desktop-settings--category[data-category="language"]'))?.click(); return 1; });
      await sleep(600);
    }
    for (const [name, pattern, count] of [['Format de la date', 'date', 4], ['Format de l’heure', 'heure|time', 3]]) {
      if (desktop) {
        const group = await tab.run((p) => {
          const g = [...document.querySelectorAll('.bc-desktop-settings--row')].find((r) => new RegExp(p, 'i').test(r.querySelector('.bc-desktop-settings--label')?.textContent ?? ''))?.querySelector('[role="radiogroup"]');
          const radios = [...(g?.querySelectorAll('[role="radio"]') ?? [])];
          return { radios: radios.length, checked: radios.filter((r) => r.getAttribute('aria-checked') === 'true').length, first: radios[0]?.textContent.trim() ?? '', outlined: !!g?.classList.contains('bc-button-group--outlined') };
        }, pattern);
        expect(`${label}: ${name} is an outlined segmented button, Système first and checked`, { radios: count, checked: 1, first: 'Système', outlined: true }, group);
        if (process.env.BC_SHOTS) await shot(tab, `choice-${label.replace(/ /g, '-')}-${count}`);
        continue;
      }
      await tab.run((p) => {
        const row = [...document.querySelectorAll('.bc-settings--row')].find((el) => new RegExp(p, 'i').test(el.querySelector('.bc-settings--label')?.textContent ?? ''));
        row?.click();
      }, pattern);
      await sleep(500);
      const menu = await tab.run(() => {
        const m = document.querySelector('.bc-row-menu');
        if (!m) return null;
        const r = m.getBoundingClientRect();
        const options = [...m.querySelectorAll('[role="option"]')];
        const selected = options.filter((o) => o.getAttribute('aria-selected') === 'true');
        return {
          listbox: !!m.querySelector('[role="listbox"]'),
          width: Math.round(r.width),
          radius: getComputedStyle(m).borderTopLeftRadius,
          options: options.length,
          heights: options.map((o) => Math.round(o.getBoundingClientRect().height)),
          selected: selected.length,
          check: selected.every((o) => !!o.querySelector('svg')),
          semibold: selected.every((o) => Number(getComputedStyle(o.querySelector('.bc-row-menu--label')).fontWeight) >= 600),
          firstLabel: options[0]?.querySelector('.bc-row-menu--label')?.textContent.trim(),
          firstExample: !!options[0]?.querySelector('.bc-row-menu--example'),
        };
      });
      if (process.env.BC_SHOTS) await shot(tab, `choice-${label.replace(/ /g, '-')}-${count}`);
      expect(`${label}: ${name} opens the anchored menu of the mock-up, Système first with its example`, {
        listbox: true, width: 280, radius: '16px', options: count, selected: 1, check: true, semibold: true,
        firstLabel: 'Système', firstExample: true,
      }, menu);
      expect(`${label}: ${name} options are 48 dp, 56 dp with an example`, true, !!menu && menu.heights.every((x) => x === 48 || x === 56) && menu.heights[0] === 56);
      await tab.run(() => document.querySelector('.bc-row-menu').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
      await sleep(300);
      expect(`${label}: Escape closes ${name}`, true, await tab.run(() => !document.querySelector('.bc-row-menu')));
    }
  }
}
