// SPDX-License-Identifier: GPL-2.0
// Task 2026-12-03-481: for a Benthic+ diver, duplicate dive computers are settled in Profil › Équipement, not in Réglages.
// Run by tests/e2e/navigation.mjs (`--computer-duplicates-only`). The logbook is the sample with three dives from
// « Shearwater Perdix 2 » (serial 4A21F7) and two from « Perdix 2 » without a serial (as an import writes it). On the Android
// phone, the iPhone, the Android tablet and the desktop:
//   - Benthic+: no « Ordinateurs du carnet » in Réglages › Ordinateurs et téléchargement nor in the Carnet's ⋮ menu;
//   - Profil › Équipement: « Ordinateurs de plongée » starts with the amber « Doublon possible » banner, its text naming
//     both pieces, and « Perdix 2 » carries the « Doublon possible » chip;
//   - « Fusionner », confirmed, merges « Perdix 2 » into « Shearwater Perdix 2 » in the logbook (its 2 dives move, the entry
//     without a serial goes) and in the equipment (its piece goes, the banner too); « Annuler » brings both back;
//   - without Benthic+, « Ordinateurs du carnet » stays in Réglages and in the Carnet's ⋮ menu.
// BC_SHOTS=<folder> keeps a capture of each look's banner.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * @param {object} h the harness of navigation.mjs, with `openPlusTab`, `core`, `work`, `home`, `sample`, `seeded` and `shot`
 */
export async function computerDuplicateFlows(h) {
  const { openTab, openPlusTab, sleep, expect, core, work, home, sample, seeded, shot } = h;
  const repo = `${path.join(home, 'carnet')}[main]`;

  // The sample with the duplicate: dives 1 to 3 from the Perdix 2 with its serial, dives 4 and 5 from the same model without.
  let n = 0;
  const file = path.join(work, 'sample-duplicate-computers.ssrf');
  writeFileSync(
    file,
    readFileSync(sample, 'utf8').replace(/<divecomputer model='Sample'>/g, (m) => {
      n++;
      if (n <= 3) return "<divecomputer model='Shearwater Perdix 2'>\n  <extradata key='Serial' value='4A21F7' />";
      if (n <= 5) return "<divecomputer model='Perdix 2'>";
      return m;
    }),
  );
  await core('importFile', { source: file, repo });

  const until = async (tab, check, arg) => {
    for (let i = 0; i < 80; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(100);
    }
    return false;
  };
  const go = (tab, p) => tab.run(async (p) => { (await import('/src/lib/navigation.svelte.js')).openOver(p); return 1; }, p);
  /** « Ordinateurs du carnet » as the logbook has it: model, serial, dives. */
  const logbookComputers = (tab) =>
    tab.run(async () => {
      const url = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /benthic-core[^/]*(\/core-api)?\.js|core-api\.js/.test(n));
      const { BenthicCore } = await import(url);
      const list = await BenthicCore.diveComputers();
      return list.filter((c) => /Perdix/.test(c.model)).map((c) => `${c.model}|${c.serial}|${c.dives}`).sort().join(' ; ');
    });
  /** What Profil › Équipement shows: the banner, the computer rows and which carry the chip. */
  const readGear = (tab) =>
    tab.run(() => {
      const page = document.querySelector('.view.tab-active .page-current') ?? document;
      const banners = [...page.querySelectorAll('.bc-computer-duplicate')].filter((b) => b.getClientRects().length);
      const banner = banners[0];
      const title = banner?.previousElementSibling?.textContent?.trim() ?? '';
      const rows = [...page.querySelectorAll('[data-gear]')].filter((r) => r.getClientRects().length);
      const names = rows.map((r) => r.querySelector('.bc-gear-page--name, .bc-gear-list--name')?.textContent?.trim() ?? '');
      return {
        banners: banners.length,
        group: title,
        title: banner?.querySelector('.bc-computer-duplicate--title')?.textContent?.trim() ?? '',
        text: banner?.querySelector('.bc-computer-duplicate--text')?.textContent?.trim() ?? '',
        button: banner?.querySelector('.bc-computer-duplicate--merge')?.textContent?.trim() ?? '',
        perdix: names.filter((x) => /Perdix/.test(x)).sort().join(' ; '),
        chips: rows.filter((r) => r.querySelector('.bc-gear-page--duplicate, .bc-gear-list--duplicate')).map((r) => r.querySelector('.bc-gear-page--name, .bc-gear-list--name')?.textContent?.trim()).join(' ; '),
      };
    });
  /** Whether « Ordinateurs du carnet » is offered in Réglages › Ordinateurs et téléchargement and in the Carnet's ⋮. */
  const offered = async (tab, desktop) => {
    // The Carnet's ⋮ first: the logbook is the page the tab opens on.
    await sleep(1200);
    let menu;
    if (desktop) {
      await tab.run(() => { /** @type {HTMLElement|null} */ ([...document.querySelectorAll(`button[aria-label="Plus d'options du carnet"]`)].find((b) => b.getClientRects().length))?.click(); return 1; });
      await sleep(500);
      menu = await tab.run(() => {
        const items = [...document.querySelectorAll('.bc-context-menu [role="menuitem"]')].map((el) => el.textContent?.trim() ?? '');
        if (!items.length) throw new Error('the logbook ⋮ menu did not open');
        return items.some((x) => x.includes('Ordinateurs du carnet'));
      });
      await tab.run(() => { document.querySelector('.bc-context-menu')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return 1; });
      await sleep(300);
    } else {
      menu = await tab.run(() => !!document.querySelector('.bc-logbook-menu')?.textContent?.includes('Ordinateurs du carnet'));
    }
    await go(tab, '/settings/');
    await sleep(1200);
    let settings;
    if (desktop) {
      await tab.run(() => { /** @type {HTMLElement|null} */ (document.querySelector('.page-current .bc-desktop-settings--category[data-category="devices"]'))?.click(); return 1; });
      await sleep(500);
      settings = await tab.run(() => {
        if (!document.querySelector('.page-current .bc-desktop-settings--pane')) throw new Error('Réglages did not open');
        return !!document.querySelector('.page-current .bc-desktop-settings--row-button[aria-label="Ordinateurs du carnet"]');
      });
    } else {
      await tab.run(() => { /** @type {HTMLElement|null} */ (document.querySelector('.bc-settings--overview-row[href="/settings/download"]'))?.click(); return 1; });
      await sleep(1000);
      settings = await tab.run(() => {
        const labels = [...document.querySelectorAll('.bc-settings--row .bc-settings--label')].filter((el) => el.getClientRects().length).map((el) => el.textContent?.trim());
        if (!labels.includes('Mettre l’ordinateur à l’heure')) throw new Error('Téléchargement did not open');
        return labels.includes('Ordinateurs du carnet');
      });
    }
    return { settings, menu };
  };

  const LOOKS = [
    ['Android phone', 390, 844, true, false, 'md'],
    ['iPhone', 390, 844, true, false, 'ios'],
    ['Android tablet', 1280, 800, false, false, 'md'],
    ['desktop', 1400, 900, false, true, 'md'],
  ];
  try {
    for (const [label, width, height, mobile, desktop, theme] of LOOKS) {
      console.log(`Duplicate computers, ${label}`);
      const tab = await openPlusTab(width, height, mobile, false, desktop, { theme });
      try {
        expect(`${label} Benthic+: no « Ordinateurs du carnet » in Réglages nor in the Carnet’s ⋮`, { settings: false, menu: false }, await offered(tab, desktop));

        // Every computer of the logbook is a piece (lib/computer-pieces.js); then Profil › Équipement. A signed-in device makes
        // those pieces only once it has synced with the account (94617cef): this device is one that has (meta/sync.json).
        await tab.run(async () => {
          const inv = await import('/src/lib/inventory.svelte.js');
          await inv.loadInventory();
          await inv.change(async (i) => {
            if (!(await i.store.read('meta/sync.json'))?.accountKey) await i.store.write('meta/sync.json', { format: 1, accountKey: 'e2e', head: '', syncedAt: new Date().toISOString(), seeded: true });
          });
          await inv.syncComputerPieces();
          return 1;
        });
        await go(tab, '/profile/gear/');
        await until(tab, () => !!document.querySelector('.bc-computer-duplicate'));
        await sleep(600);
        const before = await readGear(tab);
        expect(`${label}: « Ordinateurs de plongée » starts with the banner, « Perdix 2 » carries the chip`, {
          banners: 1,
          group: 'Ordinateurs de plongée',
          title: 'Doublon possible',
          text: '« Perdix 2 » semble être votre Shearwater Perdix 2, sans n° de série.',
          button: 'Fusionner',
          perdix: 'Perdix 2 ; Shearwater Perdix 2',
          chips: 'Perdix 2',
        }, before);
        if (process.env.BC_SHOTS) await shot(tab, `computer-duplicate-${label.replace(/\W+/g, '-')}`);
        expect(`${label}: the logbook has both entries`, { computers: 'Perdix 2||2 ; Shearwater Perdix 2|4A21F7|3' }, { computers: await logbookComputers(tab) });

        // « Fusionner », then the confirmation of « Ordinateurs du carnet ».
        await tab.run(() => { /** @type {HTMLElement} */ (document.querySelector('.bc-computer-duplicate--merge')).click(); return 1; });
        await until(tab, () => !!document.querySelector('.dialog.modal-in'));
        const dialog = await tab.run(() => document.querySelector('.dialog.modal-in .dialog-title')?.textContent?.trim() ?? '');
        expect(`${label}: Fusionner asks first`, { dialog: 'Fusionner avec Shearwater Perdix 2 ?' }, { dialog });
        await tab.run(() => { /** @type {HTMLElement} */ ([...document.querySelectorAll('.dialog.modal-in .dialog-button')].pop()).click(); return 1; });
        await until(tab, () => !!document.querySelector('.toast.bc-undo-toast'));
        await sleep(1200);
        const merged = await readGear(tab);
        expect(`${label}: merged: one Perdix piece, no banner, no chip`, { banners: 0, perdix: 'Shearwater Perdix 2', chips: '' }, merged);
        expect(`${label}: merged in the logbook: the 2 dives belong to the Perdix 2 with its serial`, { computers: 'Shearwater Perdix 2|4A21F7|5' }, { computers: await logbookComputers(tab) });
        if (process.env.BC_SHOTS) await shot(tab, `computer-duplicate-merged-${label.replace(/\W+/g, '-')}`);

        // « Annuler »: the logbook and the pieces as they were.
        await tab.run(() => { /** @type {HTMLElement} */ (document.querySelector('.toast.bc-undo-toast .toast-button')).click(); return 1; });
        await until(tab, () => !!document.querySelector('.bc-computer-duplicate'));
        await sleep(1200);
        const undone = await readGear(tab);
        expect(`${label}: Annuler brings back the piece, the banner and the chip`, { banners: 1, perdix: 'Perdix 2 ; Shearwater Perdix 2', chips: 'Perdix 2' }, undone);
        expect(`${label}: Annuler brings back the logbook entry and its dives`, { computers: 'Perdix 2||2 ; Shearwater Perdix 2|4A21F7|3' }, { computers: await logbookComputers(tab) });
        const dismissed = await tab.run(async () => (await (await import('/src/lib/inventory.svelte.js')).inventoryApi().store.list('dismissed-computers/')).length);
        expect(`${label}: Annuler removes the dismissed-computer file the merge wrote`, { dismissed: 0 }, { dismissed });
      } finally {
        await tab.send('Page.close').catch(() => {});
        tab.ws.close();
      }
    }

    // Without Benthic+: « Ordinateurs du carnet » is where it was.
    for (const [label, width, height, mobile, desktop, theme] of [LOOKS[0], LOOKS[3]]) {
      const tab = await openTab(width, height, mobile, false, desktop, { theme });
      try {
        expect(`${label} without Benthic+: « Ordinateurs du carnet » in Réglages and in the Carnet’s ⋮`, { settings: true, menu: true }, await offered(tab, desktop));
      } finally {
        await tab.send('Page.close').catch(() => {});
        tab.ws.close();
      }
    }
  } finally {
    // The blocks that follow expect the sample logbook and none of these pieces.
    await core('importFile', { source: seeded, repo });
    const tab = await openPlusTab(390, 844, true, false, false, { theme: 'md' });
    try {
      await tab.run(async () => {
        const { change, inventoryApi } = await import('/src/lib/inventory.svelte.js');
        const pieces = await inventoryApi().listGear();
        await change(async (inv) => {
          for (const g of pieces) if (/Perdix 2/.test(g.computerModel ?? '')) await inv.deleteGear(g.id);
        });
        return 1;
      });
    } finally {
      await tab.send('Page.close').catch(() => {});
      tab.ws.close();
    }
  }
}
