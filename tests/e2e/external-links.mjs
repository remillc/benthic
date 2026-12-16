// SPDX-License-Identifier: GPL-2.0
// Links that leave the app (task 2026-12-01-471), run by tests/e2e/navigation.mjs (`--external-links-only`) on the Android
// phone, the iPhone, the Android tablet, the iPad and the desktop: on À propos, « Voir sur GitHub » and « Site Web » end with the
// « open in new » mark and their accessible name ends with « Ouvre une autre app »; the rows that leave the app show the mark in
// place of the chevron, the rows that stay inside (Nouveautés, Licence, Bibliothèques libres, Confidentialité) do not. On the
// phones, the site sheet's « Ouvrir dans Maps / Plans », and the notification banner's « Ouvrir les réglages d’Android »; on the
// tablets, the dive's Carte tab. With BC_SHOTS=<folder> each screen is also saved as a screenshot.

const SPOKEN = /, (Ouvre une autre app|Opens another app)$/;

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function externalLinksFlows(h) {
  const { openTab, sleep, expect, shot, tapDive } = h;
  const snap = async (tab, name) => {
    if (process.env.BC_SHOTS) await shot(tab, `external-${name}`);
  };
  const until = async (tab, check, arg) => {
    for (let i = 0; i < 60; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(200);
    }
    return false;
  };

  /** What a link says to a screen reader, and whether its last element is the mark. */
  const readLinks = (selector) =>
    [...document.querySelectorAll(selector)]
      .filter((a) => a.getClientRects().length)
      .map((a) => ({
        href: a.getAttribute('href') ?? '',
        name: (a.getAttribute('aria-label') ?? a.textContent ?? '').replace(/\s+/g, ' ').trim(),
        mark: !!a.querySelector('.bc-external-mark svg'),
        last: a.lastElementChild?.classList.contains('bc-external-mark') || !!a.querySelector('.item-after > .bc-external-mark:last-child, .bc-about-card--row-after > .bc-external-mark:last-child'),
      }));

  const about = async (name, tab, desktop) => {
    await tab.run(async () => (await import('/src/lib/navigation.svelte.js')).openAbout());
    await until(tab, () => !!document.querySelector('.bc-about .bc-about--free-actions a'));
    await sleep(800);
    const buttons = await tab.run(readLinks, '.bc-about .bc-about--free-actions a');
    expect(`${name}: « Voir sur GitHub » and « Site Web » end with the mark and say « Ouvre une autre app »`, { count: 2, all: true }, {
      count: buttons.length,
      all: buttons.every((b) => b.mark && b.last && SPOKEN.test(b.name)),
    });
    const gap = await tab.run(() => {
      const a = document.querySelector('.bc-about .bc-about--free-actions a');
      const mark = a?.querySelector('.bc-external-mark svg')?.getBoundingClientRect();
      const range = document.createRange();
      const text = [...(a?.childNodes ?? [])].find((n) => n.nodeType === 3 && n.textContent.trim());
      if (!mark || !text) return -1;
      range.selectNodeContents(text);
      return Math.round(mark.left - range.getBoundingClientRect().right);
    });
    expect(`${name}: the mark is 6 px after the text`, true, gap >= 5 && gap <= 7);
    // The list layout's rows, or the card layout's (desktop dialog, Android tablet in landscape: bureau-maj-apropos-a-jour).
    const rows = await tab.run(readLinks, '.bc-about nav.list a.item-link, .bc-about .bc-about-card--row');
    const outside = rows.filter((r) => /^https?:|^#rate$/.test(r.href));
    const inside = rows.filter((r) => r.href.startsWith('/about/'));
    expect(`${name}: the rows that leave the app show the mark and say « Ouvre une autre app »`, { some: true, all: true }, { some: outside.length >= 4, all: outside.every((r) => r.mark && SPOKEN.test(r.name)) });
    expect(`${name}: Nouveautés, Licence, Bibliothèques libres and Confidentialité show no mark`, { count: 4, none: true }, { count: inside.length, none: inside.every((r) => !r.mark && !SPOKEN.test(r.name)) });
    await snap(tab, `${name}-about`);
    await tab.run(() => [...document.querySelectorAll('.bc-about nav.list, .bc-about .bc-about-card--group')].at(-1)?.scrollIntoView({ block: 'end' }));
    await sleep(400);
    await snap(tab, `${name}-about-rows`);
    if (desktop) return;
    // Bibliothèques libres: each library leaves the app.
    await tab.run(async () => (await import('/src/lib/navigation.svelte.js')).openOver('/about/libraries'));
    await until(tab, () => !!document.querySelector('.page-current.bc-about-libraries a.item-link'));
    await sleep(600);
    const libs = await tab.run(readLinks, '.page-current.bc-about-libraries a.item-link');
    expect(`${name}: each library shows the mark and says « Ouvre une autre app »`, { some: true, all: true }, { some: libs.length > 3, all: libs.every((r) => r.mark && SPOKEN.test(r.name)) });
  };

  const siteSheet = async (name, tab) => {
    const site = await tab.run(async () => {
      const { cachedSites } = await import('/src/lib/core-cache.js');
      return ((await cachedSites()) ?? []).find((s) => s.latUdeg || s.lonUdeg)?.uuid ?? null;
    });
    if (!site) return expect(`${name}: a site with a position`, true, false);
    await tab.run(async (uuid) => (await import('/src/lib/navigation.svelte.js')).openOver(`/sites/${uuid}`), site);
    await until(tab, () => !!document.querySelector('.page-current .bc-site-sheet--ios-open, .page-current .bc-site-sheet--coords a'));
    await sleep(800);
    const links = await tab.run(readLinks, '.page-current .bc-site-sheet--ios-open, .page-current .bc-site-sheet--coords a');
    expect(`${name}: « Ouvrir dans Maps / Plans » shows the mark and says « Ouvre une autre app »`, { count: 1, mark: true, spoken: true }, { count: links.length, mark: links[0]?.mark, spoken: SPOKEN.test(links[0]?.name ?? '') });
    await tab.run(() => document.querySelector('.page-current .bc-site-sheet--ios-open, .page-current .bc-site-sheet--coords')?.scrollIntoView({ block: 'center' }));
    await sleep(300);
    await snap(tab, `${name}-site`);
  };

  const notifications = async (name, tab) => {
    await tab.run(async () => ((await import('/src/lib/navigation.svelte.js')).openOver('/settings/notifications'), 1));
    // The page reads the system's answer when it opens: the refusal is set once it has.
    await sleep(1500);
    await until(tab, async () => {
      (await import('/src/lib/push-notifications.svelte.js')).pushState.view = 'refused';
      return !!document.querySelector('.page-current .bc-notify-refused button');
    });
    await sleep(600);
    const links = await tab.run(readLinks, '.page-current .bc-notify-refused button');
    expect(`${name}: the notification settings button shows the mark and says « Ouvre une autre app »`, { count: 1, mark: true, spoken: true }, { count: links.length, mark: links[0]?.mark, spoken: SPOKEN.test(links[0]?.name ?? '') });
    await snap(tab, `${name}-notifications`);
  };

  /** The Carte tab's link the diver can see: scrolled into view, and the element at its centre is the link itself. */
  const visibleMaps = () => {
    for (const el of document.querySelectorAll('.bc-dive-detail .bc-desktop-dive-fields--maps-link')) {
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      if (el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) {
        el.setAttribute('data-e2e-visible', '');
        return true;
      }
    }
    return false;
  };

  const diveMap = async (name, tab) => {
    await tapDive(tab);
    await until(tab, () => !!document.querySelector('.bc-dive-detail [role="tab"][data-tab="map"]'));
    // The first dive may have no position: the next rows, until a Carte tab shows « Ouvrir dans Maps / Plans ».
    for (let i = 0; i < 8; i++) {
      await tab.run(() => (/** @type {HTMLElement} */ (document.querySelector('.bc-dive-detail [role="tab"][data-tab="map"]'))?.click(), 1));
      await sleep(700);
      if (await tab.run(visibleMaps)) break;
      await tab.run((n) => (/** @type {HTMLElement} */ ([...document.querySelectorAll('a.bc-dive-row--link')][n])?.click(), 1), i + 1);
      await sleep(1200);
    }
    await until(tab, visibleMaps);
    await sleep(600);
    const links = await tab.run(readLinks, '.bc-desktop-dive-fields--maps-link[data-e2e-visible]');
    expect(`${name}: the Carte tab's « Ouvrir dans Maps / Plans » ends with the mark and says « Ouvre une autre app »`, { mark: true, last: true, spoken: true }, { mark: links[0]?.mark, last: links[0]?.last, spoken: SPOKEN.test(links[0]?.name ?? '') });
    await tab.run(visibleMaps);
    await sleep(300);
    await snap(tab, `${name}-dive-map`);
  };

  for (const [name, args, kind] of [
    ['android-phone', [390, 844, true, false, false, { theme: 'md' }], 'phone'],
    ['iphone', [390, 844, true, false, false, { theme: 'ios' }], 'phone'],
    ['android-tablet', [1280, 800, true, false, false, { theme: 'md' }], 'tablet'],
    ['ipad', [1180, 820, true, false, false, { theme: 'ios' }], 'tablet'],
    ['desktop', [1400, 900, false, false, true, { theme: 'md' }], 'desktop'],
  ]) {
    console.log(`External links: ${name}`);
    let tab = await openTab(...args);
    await sleep(1500);
    await about(name, tab, kind === 'desktop');
    tab.ws.close();
    if (kind === 'desktop') continue;
    tab = await openTab(...args);
    await sleep(1500);
    if (kind === 'phone') {
      await siteSheet(name, tab);
      if (name === 'android-phone') {
        tab.ws.close();
        tab = await openTab(...args);
        await sleep(1500);
        await notifications(name, tab);
      }
    } else {
      await diveMap(name, tab);
    }
    tab.ws.close();
  }
}
