// SPDX-License-Identifier: GPL-2.0
// The suggested weight on every device (task 2026-12-02-477), run by tests/e2e/navigation.mjs (`--weight-suggestion-only`), on
// the five looks: Android phone (the reference, unchanged; also at 360 px), iPhone, Android tablet, iPad and the desktop. The
// logbook's most recent dive and an earlier dive with the same cylinders and water get the same suit; the earlier one gets a
// weight, the recent one none. Its Équipement then shows the amber banner at the top of the « Lest » card (iPhone and iPad: the
// iOS row, 17/13 pt; Christian, 3 December 2026), « Suggestion : … » on one line, with the same weight on every look; « Utiliser » fills the weights with the earlier dive's; ✕ hides it for that dive.
// With BC_SHOTS=<folder> each look is saved as a screenshot.

const SUIT = 'Suggestion e2e 7 mm';
/** The earlier dive's weight: 12 lb on its belt. */
const SOURCE_WEIGHTS = [{ description: 'belt', grams: 5443 }];

/**
 * @param {object} h the harness of navigation.mjs, with `shot`
 */
export async function weightSuggestionFlows(h) {
  const { openTab, closeOtherTabs, sleep, shot, expect } = h;

  /**
   * In the page, once the logbook is loaded: the most recent dive and the latest earlier one with the same cylinders and water
   * get SUIT; the earlier one SOURCE_WEIGHTS, the recent one no weight. `restore` puts back what they had.
   * @param {[string, { description: string, grams: number }[], any]} args
   */
  const seed = async ([suit, weights, restore]) => {
    const url = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /benthic-core[^/]*(\/core-api)?\.js|core-api\.js/.test(n));
    const { BenthicCore: core } = await import(url);
    const { logbook, saveDiveChanges } = await import('/src/lib/logbook.svelte.js');
    const as = (/** @type {any[]} */ w) => w.map((x) => JSON.stringify({ description: x.description, grams: x.grams }));
    if (restore) {
      // Each page reads the logbook again: a dive is found by its start and number, not by the id of the first page.
      for (const d of restore) {
        const id = logbook.dives.find((x) => x.date === d.date && (x.number ?? 0) === d.number)?.id;
        if (id != null) await saveDiveChanges(id, { suit: d.suit, weights: as(d.weights) });
      }
      return null;
    }
    const newest = (a, b) => (a.date === b.date ? (b.number ?? 0) - (a.number ?? 0) : a.date < b.date ? 1 : -1);
    const dives = [...logbook.dives].sort(newest);
    const latest = await core.getDive({ id: dives[0].id });
    const key = (d) => (d.cylinders ?? []).map((c) => Math.round((c.sizeMl || 0) / 100)).sort((a, b) => a - b).join(',');
    let source = null;
    for (const d of dives.slice(1, 200)) {
      const full = await core.getDive({ id: d.id });
      if (key(full) === key(latest) && (full.waterType ?? '') === (latest.waterType ?? '')) {
        source = { ...full, id: d.id, date: d.date, number: d.number ?? 0 };
        break;
      }
    }
    if (!source) return null;
    const before = [
      { date: source.date, number: source.number, suit: source.suit ?? '', weights: source.weights ?? [] },
      { date: dives[0].date, number: dives[0].number ?? 0, suit: latest.suit ?? '', weights: latest.weights ?? [] },
    ];
    await saveDiveChanges(source.id, { suit, weights: as(weights) });
    await saveDiveChanges(dives[0].id, { suit, weights: [] });
    return { latest: dives[0].id, before };
  };
  /** The weights of a dive, as the core has them. */
  const weightsOf = (tab, id) =>
    tab.run(async (n) => {
      const url = performance.getEntriesByType('resource').map((r) => r.name).find((x) => /benthic-core[^/]*(\/core-api)?\.js|core-api\.js/.test(x));
      const { BenthicCore: core } = await import(url);
      return ((await core.getDive({ id: n })).weights ?? []).map((w) => ({ description: w.description, grams: w.grams }));
    }, id);
  /** @type {any[]|null} */
  let original = null;

  /** Polls the page until `check` is true. */
  const waitFor = async (tab, check, arg) => {
    for (let i = 0; i < 100; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };

  /** The banner on screen: where it is, its texts and look, and what is above and under it. */
  const read = () => {
    const visible = (/** @type {Element} */ x) => x.getBoundingClientRect().width > 0;
    const card = [...document.querySelectorAll('[data-card="weights"]')].find(visible);
    const banner = card && [...card.querySelectorAll('.bc-weight-suggestion')].find(visible);
    if (!banner) return { shown: false, card: !!card };
    const b = banner.getBoundingClientRect();
    const title = card.querySelector('.bc-desktop-equipment-card--title, [role="heading"], h3');
    const firstWeight = [...card.querySelectorAll('.bc-desktop-weights--chip, .bc-desktop-weights--row, .bc-dive-weight-rows--row, .bc-dive-weight-rows--add, .bc-desktop-weights--add')].find(visible);
    const style = getComputedStyle(banner);
    const use = /** @type {HTMLElement} */ (banner.querySelector('.bc-weight-suggestion--use'));
    return {
      shown: true,
      ios: banner.classList.contains('bc-weight-suggestion--ios'),
      phoneRows: !!banner.closest('.bc-dive-weight-rows'),
      title: banner.querySelector('.bc-weight-suggestion--title')?.textContent?.trim() ?? '',
      from: banner.querySelector('.bc-weight-suggestion--from')?.textContent?.trim() ?? '',
      titleSize: getComputedStyle(/** @type {Element} */ (banner.querySelector('.bc-weight-suggestion--title'))).fontSize,
      fromSize: getComputedStyle(/** @type {Element} */ (banner.querySelector('.bc-weight-suggestion--from'))).fontSize,
      useHeight: Math.round(use.getBoundingClientRect().height),
      oneLine: (/** @type {HTMLElement} */ (banner.querySelector('.bc-weight-suggestion--title'))).getClientRects().length === 1 && (/** @type {HTMLElement} */ (banner.querySelector('.bc-weight-suggestion--title'))).offsetHeight < 30,
      fits: banner.scrollWidth <= banner.clientWidth + 1 && b.right <= card.getBoundingClientRect().right,
      close: !!banner.querySelector('.bc-weight-suggestion--close'),
      amber: style.backgroundColor,
      underTitle: !title || title.getBoundingClientRect().bottom <= b.top + 1,
      aboveWeights: !firstWeight || b.bottom <= firstWeight.getBoundingClientRect().top + 1,
    };
  };
  const click = (sel) => {
    const card = [...document.querySelectorAll('[data-card="weights"]')].find((x) => x.getBoundingClientRect().width > 0);
    /** @type {HTMLElement|null|undefined} */ (card?.querySelector(sel))?.click();
    return 1;
  };

  /** @type {string|null} */
  let reference = null;
  for (const [name, width, height, mobile, desktop, theme, phone] of [
    ['Android phone', 390, 844, true, false, 'md', true],
    ['Android phone 360', 360, 780, true, false, 'md', true],
    ['iPhone', 390, 844, true, false, 'ios', true],
    ['Android tablet', 1280, 800, true, false, 'md', false],
    ['iPad', 1180, 820, true, false, 'ios', false],
    ['desktop', 1400, 900, false, true, 'md', false],
  ]) {
    console.log(`Suggested weight: ${name}, ${width}x${height}`);
    const tab = await openTab(width, height, mobile, false, desktop, { theme });
    await closeOtherTabs?.(tab.targetId);
    await tab.send('Page.bringToFront');
    const tag = name.replace(/\W+/g, '-').toLowerCase();
    await waitFor(tab, () => !!document.querySelector('a[href^="/dives/"], .bc-dive-detail [role="tab"]'));
    await sleep(1200);
    const seeded = await tab.run(seed, [SUIT, SOURCE_WEIGHTS, null]);
    if (!seeded) {
      expect(`${name}: an earlier dive has the same cylinders and water as the most recent one`, { found: true }, { found: false });
      tab.ws.close();
      continue;
    }
    original ??= seeded.before;
    const latest = { id: seeded.latest };
    await sleep(600);
    if (phone) await tab.run(() => ([...document.querySelectorAll('#view-logbook a[href^="/dives/"]')].find((a) => a.getBoundingClientRect().top > 60 && a.getBoundingClientRect().width > 0)?.click(), 1));
    await waitFor(tab, () => [...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="equipment"]')].some((x) => x.getBoundingClientRect().width > 0));
    await sleep(800);
    await tab.run(() => ([...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="equipment"]')].find((x) => x.getBoundingClientRect().width > 0)?.click(), 1));
    const appeared = await waitFor(tab, () => [...document.querySelectorAll('[data-card="weights"] .bc-weight-suggestion')].some((x) => x.getBoundingClientRect().width > 0));
    await tab.run(() => ([...document.querySelectorAll('[data-card="weights"]')].find((x) => x.getBoundingClientRect().width > 0)?.scrollIntoView({ block: 'center' }), 1));
    await sleep(500);
    let r = await tab.run(read);
    const ios = name === 'iPad' || name === 'iPhone';
    reference ??= r.shown ? `${r.title} · ${r.from}` : null;
    expect(`${name}: the amber banner shows at the top of « Lest », under its title, above the weights`, { shown: true, underTitle: true, aboveWeights: true }, { shown: appeared && r.shown, underTitle: r.underTitle, aboveWeights: r.aboveWeights });
    expect(`${name}: the same suggestion as the Android phone`, { text: reference }, { text: r.shown ? `${r.title} · ${r.from}` : null });
    expect(`${name}: « Suggestion : … » on one line, the banner inside the card`, { oneLine: true, fits: true }, { oneLine: r.oneLine, fits: r.fits });
    if (name.startsWith('Android phone')) expect(`${name}: unchanged, inside the weight rows, 16/13 px, a 40 px « Utiliser »`, { phoneRows: true, ios: false, titleSize: '16px', fromSize: '13px', useHeight: 40, close: true }, { phoneRows: r.phoneRows, ios: r.ios, titleSize: r.titleSize, fromSize: r.fromSize, useHeight: r.useHeight, close: r.close });
    else if (ios) expect(`${name}: the iOS row, sizes 17/13, a 32 pt « Utiliser » capsule, a ×`, { ios: true, titleSize: '17px', fromSize: '13px', useHeight: 32, close: true }, { ios: r.ios, titleSize: r.titleSize, fromSize: r.fromSize, useHeight: r.useHeight, close: r.close });
    else expect(`${name}: the phone's banner, 16/13 px, a 40 px « Utiliser »`, { ios: false, titleSize: '16px', fromSize: '13px', useHeight: 40, close: true }, { ios: r.ios, titleSize: r.titleSize, fromSize: r.fromSize, useHeight: r.useHeight, close: r.close });
    if (process.env.BC_SHOTS) await shot(tab, `weight-suggestion-${tag}`);

    // « Utiliser »: the earlier dive's weights become this dive's; the banner leaves (the total is the suggestion now).
    await tab.run(click, '.bc-weight-suggestion--use');
    await waitFor(tab, () => ![...document.querySelectorAll('[data-card="weights"] .bc-weight-suggestion')].some((x) => x.getBoundingClientRect().width > 0));
    await sleep(600);
    const filled = await weightsOf(tab, latest.id);
    r = await tab.run(read);
    expect(`${name}: « Utiliser » fills the weights with the earlier dive's, the banner leaves`, { weights: JSON.stringify(SOURCE_WEIGHTS), shown: false }, { weights: JSON.stringify(filled), shown: r.shown });

    // No weight again: the banner is back; ✕ hides it for that dive.
    await tab.run(async (id) => {
      const { saveDiveChanges } = await import('/src/lib/logbook.svelte.js');
      await saveDiveChanges(id, { weights: [] });
      return 1;
    }, latest.id);
    const back = await waitFor(tab, () => [...document.querySelectorAll('[data-card="weights"] .bc-weight-suggestion')].some((x) => x.getBoundingClientRect().width > 0));
    await tab.run(click, '.bc-weight-suggestion--close');
    await sleep(700);
    r = await tab.run(read);
    const stays = (await weightsOf(tab, latest.id)).length;
    expect(`${name}: with no weight the banner is back; ✕ hides it and changes no weight`, { back: true, shown: false, weights: 0 }, { back, shown: r.shown, weights: stays });
    // The two dives as the sample had them, after the last look.
    if (name === 'desktop' && original) await tab.run(seed, [SUIT, SOURCE_WEIGHTS, original]);
    tab.ws.close();
  }
}
