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
    await tab.run((r) => document.querySelector(`[data-row="${r}"], a[href="#${r}"]`)?.click(), row);
    await sleep(2500);
    const got = await tab.run(() => {
      const offer = document.querySelector('.bc-welcome.modal-in .bc-plus--screen-offer');
      const box = offer?.getBoundingClientRect();
      let opacity = 1;
      for (let e = offer; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
      const without = [...document.querySelectorAll('.bc-welcome button')].some((b) => /sans abonnement|without/i.test(b.textContent));
      const back = document.querySelector('.bc-welcome .bc-plus-hero--back');
      const r = back?.getBoundingClientRect();
      return { drawn: !!box && box.width > 300 && box.height > 300, opaque: opacity > 0.99, way_out: without, top_exit: !!r && r.width >= 44 && r.height >= 44 && r.left < 20 && r.top < 120 };
    });
    expect(`tools > account sheet > ${row} opens the offer`, { drawn: true, opaque: true, way_out: true, top_exit: true }, got);
    // The first row leaves by the exit at the top (the chevron of the mock-ups), the second by « Continuer sans abonnement ».
    if (row === 'offer-sync') await tab.run(() => document.querySelector('.bc-welcome .bc-plus-hero--back')?.click());
    else await tab.run(() => [...document.querySelectorAll('.bc-welcome button')].find((b) => /sans abonnement|without/i.test(b.textContent))?.click());
    await sleep(2000);
    const left = await tab.run(() => ({ offer_closed: !document.querySelector('.bc-welcome.modal-in'), account_sheet: !!document.querySelector('[data-row="offer-sync"]') }));
    expect(`tools > ${row}: leaving the offer returns to the account sheet`, { offer_closed: true, account_sheet: true }, left);
    await tab.run(() => document.querySelector('.bc-account-sheet [data-close], .sheet-backdrop')?.click());
    await sleep(600);
  }
}
