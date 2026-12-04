// SPDX-License-Identifier: GPL-2.0
// The free account sheet's two Benthic+ rows on an iPhone SE (375x667, iOS look), opened from Outils: each one opens the
// offer, drawn (not transparent), with a way out, and the offer can be opened again after leaving it. Run by
// tests/e2e/navigation.mjs (`--tools-offer-only`). Report of 4 December 2026: a blank page without any bar on an iPhone SE.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function toolsOfferFlows(h) {
  const { openTab, sleep, expect, tapText } = h;
  const tab = await openTab(375, 667, true, false, false, { theme: 'ios' });
  await tapText(tab, '^\s*Outils\s*$', 'body');
  await sleep(800);
  for (const row of ['offer-sync', 'offer-profile']) {
    await tab.run(() => document.querySelector('.page-current .bc-account-avatar, .bc-account-avatar')?.click());
    await sleep(1200);
    await tab.run((r) => document.querySelector(`[data-row="${r}"]`)?.click(), row);
    await sleep(2500);
    const got = await tab.run(() => {
      const offer = document.querySelector('.bc-welcome.modal-in .bc-plus--screen-offer');
      const box = offer?.getBoundingClientRect();
      let opacity = 1;
      for (let e = offer; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
      const without = [...document.querySelectorAll('.bc-welcome button')].some((b) => /sans abonnement|without/i.test(b.textContent));
      return { drawn: !!box && box.width > 300 && box.height > 300, opaque: opacity > 0.99, way_out: without };
    });
    expect(`tools > account sheet > ${row} opens the offer`, { drawn: true, opaque: true, way_out: true }, got);
    await tab.run(() => [...document.querySelectorAll('.bc-welcome button')].find((b) => /sans abonnement|without/i.test(b.textContent))?.click());
    await sleep(2000);
  }
}
