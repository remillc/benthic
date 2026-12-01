// SPDX-License-Identifier: GPL-2.0
// The five stars of the dive detail's Informations tab (« Appréciation » and the conditions of « Conditions ») stay inside their
// card at every tablet and desktop width (Christian's report of 1 December 2026: on the iPad the fifth star left its column).
// Run by tests/e2e/navigation.mjs (`--rating-stars-only`). For each size it opens the first dive, switches every condition on
// (Settings › extra conditions) and checks, for each stars row: the last star's target inside the card (it may reach into the
// card's padding, never past it), the « N sur 5 » text inside the card's content box, and the star targets at least 44 px wide
// and tall (36 px in the desktop layout; both as the mock-ups draw them). With BC_SHOTS=<folder>: screenshots of both cards
// at each size.

/** The iPad sizes (iOS look), the Android tablets (md look), the phones, and the desktop window: 768 px (its narrowest, the
 * tablet layout), 1024 px, and 1200 px (the narrowest desktop layout). */
export const STAR_SIZES = [
  ['iPad mini portrait', 744, 1133, 'ios'],
  ['iPad mini landscape', 1133, 744, 'ios'],
  ['iPad (A16) portrait', 820, 1180, 'ios'],
  ['iPad (A16) landscape', 1180, 820, 'ios'],
  ['iPad Air 11 portrait', 820, 1180, 'ios'],
  ['iPad Air 11 landscape', 1180, 820, 'ios'],
  ['SM-P613 landscape', 1340, 800, 'md'],
  ['SM-P613 portrait', 800, 1340, 'md'],
  ['Android phone', 390, 844, 'md'],
  ['iPhone', 390, 844, 'ios'],
  ['desktop 768', 768, 800, 'md', true],
  ['desktop 1024', 1024, 800, 'md', true],
  ['desktop 1200', 1200, 800, 'md', true],
];

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function ratingStarsFlows(h) {
  const { openTab, sleep, expect, shot, tapDive, closeOtherTabs } = h;
  const seen = new Set();
  for (const [label, width, height, theme, desktop] of STAR_SIZES) {
    // The two iPads of the same size give the same page: measured once.
    const key = `${width}x${height}${theme}${desktop ? 'd' : ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    console.log(`${label}, ${width}x${height} (${theme}): the stars inside their card`);
    const tab = await openTab(width, height, !desktop, false, !!desktop, { theme });
    await closeOtherTabs?.(tab.targetId);
    const waitFor = async (check) => {
      for (let i = 0; i < 100; i++) {
        if (await tab.run(check).catch(() => false)) return true;
        await sleep(150);
      }
      return false;
    };
    await tab.run(async () => {
      (await import('/src/lib/settings.svelte.js')).settings.extraConditions = true;
      return 1;
    });
    if (desktop) {
      await waitFor(() => !!document.querySelector('.bc-desktop-logbook--row'));
      await tab.run(() => (document.querySelector('.bc-desktop-logbook--row')?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })), 1));
    } else await tapDive(tab);
    await waitFor(() => !!document.querySelector('[role="tab"][data-tab="info"]'));
    await tab.run(() => (/** @type {HTMLElement|null} */ (document.querySelector('[role="tab"][data-tab="info"]'))?.click(), 1));
    await waitFor(() => document.querySelectorAll('[data-card="conditions"] .bc-desktop-stars-row').length >= 5);
    await sleep(400);
    const rows = await tab.run(() =>
      [...document.querySelectorAll('.bc-desktop-stars-row')]
        .filter((row) => row.getClientRects().length && !row.closest('.bc-pane-opening'))
        // A page kept by the router under the current one draws the same rows at the same place: measured once.
        .filter((row, i, all) => all.findIndex((o) => o.getAttribute('data-field') === row.getAttribute('data-field') && Math.round(o.getBoundingClientRect().top) === Math.round(row.getBoundingClientRect().top)) === i)
        .map((row) => {
          const card = /** @type {HTMLElement} */ (row.closest('.bc-desktop-equipment-card'));
          const c = card.getBoundingClientRect();
          const style = getComputedStyle(card);
          const inner = c.right - parseFloat(style.borderRightWidth);
          const right = inner - parseFloat(style.paddingRight);
          const stars = [...row.querySelectorAll('.bc-desktop-stars-row--star')].map((s) => s.getBoundingClientRect());
          const last = stars[stars.length - 1];
          const value = row.querySelector('.bc-desktop-stars-row--value')?.getBoundingClientRect();
          return {
            name: row.getAttribute('data-field'),
            column: Math.round(c.width),
            starRight: Math.round(last.right),
            valueRight: Math.round(value?.right ?? 0),
            cardRight: Math.round(right),
            innerRight: Math.round(inner),
            starLeft: Math.round(stars[0].left),
            innerLeft: Math.round(c.left + parseFloat(style.borderLeftWidth)),
            target: Math.round(Math.min(...stars.map((s) => Math.min(s.width, s.height)))),
          };
        }),
    );
    for (const r of rows) console.log(`   ${r.name}: card ${r.column} px, last star's target ${r.starRight - r.cardRight} px past the content edge (${r.starRight - r.innerRight} past the card), text ${r.valueRight - r.cardRight}, target ${r.target} px`);
    const min = desktop && width >= 1200 ? 36 : 44;
    expect(
      `${label}: every stars row (${rows.length}) keeps its stars inside the card and its text inside the content, targets of ${min} px or more`,
      { rows: true, inside: true, text: true, targets: true },
      {
        rows: rows.length >= 6,
        inside: rows.every((r) => r.starRight <= r.innerRight && r.starLeft >= r.innerLeft),
        text: rows.every((r) => r.valueRight <= r.cardRight),
        targets: rows.every((r) => r.target >= min),
      },
    );
    if (process.env.BC_SHOTS) {
      for (const card of ['rating', 'conditions']) {
        await tab.run((c) => ([...document.querySelectorAll(`[data-card="${c}"]`)].forEach((e) => e.scrollIntoView({ block: "center" })), 1), card);
        await sleep(300);
        await shot(tab, `rating-stars-${label.replace(/\W+/g, '-')}-${card}`);
      }
    }
    tab.ws.close();
  }
}
