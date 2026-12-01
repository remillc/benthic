// SPDX-License-Identifier: GPL-2.0
// « Combinaison | Étanche », the dive's thermal protection (task 2026-12-01-470, Christian's answer of 1 December 2026), run by
// tests/e2e/navigation.mjs (`--dive-protection-only`): on the iPhone, the Android phone, the Android tablet and the desktop, the
// dive's Équipement section shows the choice first in « Protection thermique », with that platform's segmented control (iOS's
// on the iPhone, Material's outlined one on Android, the desktop's on the desktop); a choice is kept in the dive's equipment
// record (never the log). With BC_SHOTS=<folder> each device is saved as a screenshot.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function diveProtectionFlows(h) {
  const { openTab, closeOtherTabs, sleep, shot, expect } = h;

  /** Polls the page until `check` is true. @param {any} tab @param {(a?: any) => boolean} check */
  const waitFor = async (tab, check, arg) => {
    for (let i = 0; i < 100; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };

  /** The choice as shown. */
  const read = () => {
    const field = [...document.querySelectorAll('[data-field="protection"]')].find((x) => x.getBoundingClientRect().width > 0);
    const group = field?.querySelector('.bc-button-group');
    const buttons = [...(group?.querySelectorAll('[role="radio"]') ?? [])];
    const card = field?.closest('[data-card="protection"]');
    const suit = card?.querySelector('[data-field="suit"]');
    return {
      shown: !!field,
      firstInCard: !!card && !!field && !!suit && (field.compareDocumentPosition(suit) & Node.DOCUMENT_POSITION_FOLLOWING) > 0,
      labels: buttons.map((x) => x.textContent.trim()).join(','),
      outlined: !!group?.classList.contains('bc-button-group--outlined'),
      desktopLook: !!group?.classList.contains('bc-button-group--desktop'),
      chosen: buttons.find((x) => x.getAttribute('aria-checked') === 'true')?.textContent.trim() ?? '',
    };
  };

  for (const [name, width, height, mobile, desktop, theme, look] of [
    ['iPhone', 390, 844, true, false, 'ios', { outlined: false, desktopLook: false }],
    ['Android phone', 390, 844, true, false, 'md', { outlined: true, desktopLook: false }],
    ['Android tablet', 1280, 800, false, false, 'md', { outlined: true, desktopLook: false }],
    ['desktop', 1440, 900, false, true, 'md', { outlined: true, desktopLook: true }],
  ]) {
    console.log(`Thermal protection: ${name}, ${width}x${height}`);
    const tab = await openTab(width, height, mobile, false, desktop, { theme });
    await closeOtherTabs?.(tab.targetId);
    await tab.send('Page.bringToFront');
    await waitFor(tab, () => !!document.querySelector('a[href^="/dives/"], .bc-dive-detail [role="tab"]'));
    await sleep(1500);
    // A phone opens the dive from the list; a tablet and the desktop show the first dive beside it.
    if (mobile) {
      await tab.run(() => ([...document.querySelectorAll('#view-logbook a[href^="/dives/"]')].find((a) => a.getBoundingClientRect().top > 60 && a.getBoundingClientRect().width > 0)?.click(), 1));
    }
    await waitFor(tab, () => [...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="equipment"]')].some((x) => x.getBoundingClientRect().width > 0));
    await sleep(800);
    await tab.run(() => ([...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="equipment"]')].find((x) => x.getBoundingClientRect().width > 0)?.click(), 1));
    await waitFor(tab, () => [...document.querySelectorAll('[data-field="protection"]')].some((x) => x.getBoundingClientRect().width > 0));
    await sleep(800);
    await tab.run(() => ([...document.querySelectorAll('[data-field="protection"]')].find((x) => x.getBoundingClientRect().width > 0)?.scrollIntoView({ block: 'center' }), 1));
    await sleep(500);
    let r = await tab.run(read);
    expect(`${name}: « Combinaison | Étanche » first in Protection thermique, the platform's segmented control`, { shown: true, firstInCard: true, labels: 'Combinaison,Étanche', ...look }, r);
    const want = r.chosen === 'Étanche' ? 'Combinaison' : 'Étanche';
    await tab.run((w) => ([...document.querySelectorAll('[data-field="protection"] [role="radio"]')].find((x) => x.getBoundingClientRect().width > 0 && x.textContent.trim() === w)?.click(), 1), want);
    await sleep(1000);
    r = await tab.run(read);
    const stored = await tab.run(async (w) => {
      const { inventoryApi } = await import('/src/lib/inventory.svelte.js');
      return { stored: (await inventoryApi().listDiveEquipment()).some((x) => x.protection === (w === 'Étanche' ? 'dry' : 'wet')) };
    }, want);
    expect(`${name}: « ${want} » chosen and stored in the dive's equipment record`, { chosen: want, stored: true }, { ...r, ...stored });
    if (process.env.BC_SHOTS) await shot(tab, `protection-${name.replace(/\W+/g, '-').toLowerCase()}`);
    tab.ws.close();
  }
}
