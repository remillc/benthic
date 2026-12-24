// SPDX-License-Identifier: GPL-2.0
// The dive's Équipement tab in two columns on a wide pane (task 2026-12-02-478; mock-ups bureau-carnet-onglet-equipement-large,
// bureau-carnet-onglet-equipement-lest, tablette-plongee-equipement-large), run by tests/e2e/navigation.mjs
// (`--equipment-columns-only`):
//  - desktop: a 1920 px window shows two columns, Kit, Ordinateurs de plongée and Lest at the left, Protection thermique and
//    Autre équipement at the right, 14 px apart and aligned at the top; a 1440 px window shows one column in the old order;
//  - dragging the table's handle (its arrow keys) switches between one and two columns at 900 px of dive pane;
//  - iPad: a 13-inch iPad in landscape shows two columns 24 pt apart, 1040 pt wide at most; an 11-inch iPad in landscape and
//    the portraits show one; with the two columns the tab row widens with the content and starts at its left edge (Christian,
//    2 December 2026), and goes back to its centred 640 pt column on the other tabs.
// With BC_SHOTS=<folder> each case is also saved as a screenshot, for the side-by-side check with the mock-ups.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function equipmentColumnsFlows(h) {
  const { openTab, closeOtherTabs, sleep, expect, shot } = h;

  /** Polls the page until `check` is true. @param {any} tab @param {(a?: any) => boolean} check */
  const waitFor = async (tab, check, arg) => {
    for (let i = 0; i < 100; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  const snap = async (tab, name) => {
    if (process.env.BC_SHOTS) await shot(tab, `equipment-columns-${name}`);
  };

  /**
   * The Équipement tab's cards: which are at the left and at the right, the gap between the columns, the tops of the two
   * columns, the content's width and the width of the dive pane (the page of the dive detail).
   */
  const read = () => {
    const live = [...document.querySelectorAll('.bc-desktop-dive-fields--equipment.bc-desktop-dive-fields--gear')].filter((e) => !e.closest('.bc-pane-opening') && e.getBoundingClientRect().width > 0);
    const root = live[live.length - 1];
    if (!root) return { found: false };
    const cards = [...root.querySelectorAll('.bc-desktop-equipment-card')].map((c) => ({ name: c.getAttribute('data-card'), r: c.getBoundingClientRect() }));
    const lefts = [...new Set(cards.map((c) => Math.round(c.r.left)))].sort((a, b) => a - b);
    const leftCol = cards.filter((c) => Math.round(c.r.left) === lefts[0]);
    const rightCol = cards.filter((c) => Math.round(c.r.left) !== lefts[0]);
    const page = root.closest('.page');
    const fields = root.closest('.bc-desktop-dive-fields');
    const sorted = [...cards].sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);
    return {
      found: true,
      columns: lefts.length,
      left: leftCol.map((c) => c.name).join(','),
      right: rightCol.map((c) => c.name).join(','),
      order: sorted.map((c) => c.name).join(','),
      gap: rightCol.length ? Math.round(rightCol[0].r.left - leftCol[0].r.right) : 0,
      topsAligned: rightCol.length ? Math.abs(rightCol[0].r.top - leftCol[0].r.top) < 1 : false,
      equalWidths: rightCol.length ? Math.abs(rightCol[0].r.width - leftCol[0].r.width) < 1 : false,
      content: Math.round((rightCol.length ? rightCol[0].r.right : leftCol[0].r.right) - leftCol[0].r.left),
      // The content of the column, without its side margins.
      fields: Math.round(fields ? fields.getBoundingClientRect().width - parseFloat(getComputedStyle(fields).paddingLeft) - parseFloat(getComputedStyle(fields).paddingRight) : 0),
      pane: Math.round(page?.getBoundingClientRect().width ?? 0),
      contentLeft: Math.round(leftCol[0].r.left),
      tabsLeft: Math.round(page?.querySelector('.bc-dive-detail--tabs')?.getBoundingClientRect().left ?? -1),
      tabsWidth: Math.round(page?.querySelector('.bc-dive-detail--tabs')?.getBoundingClientRect().width ?? 0),
    };
  };

  // --- Desktop ------------------------------------------------------------------------------------------------------
  for (const [width, height, want] of [
    [1920, 1080, 2],
    [1440, 900, 1],
  ]) {
    console.log(`Desktop, ${width}x${height}: the Équipement tab in ${want === 2 ? 'two columns' : 'one column'}`);
    const tab = await openTab(width, height, false, false, true, { theme: 'md' });
    await closeOtherTabs?.(tab.targetId);
    await tab.send('Page.bringToFront');
    await tab.run(() => window.__benthicPlusAccount({ signedIn: true, subscribed: true, email: 'diver@benthic.test' }));
    await waitFor(tab, () => !!document.querySelector('.bc-desktop-logbook--row'));
    await tab.run(async () => {
      // Each window starts from the default table width, whatever an earlier run left.
      const desk = await import('/src/lib/desktop-logbook.svelte.js');
      desk.setTableWidth(null);
      return 1;
    });
    await tab.run(() => (document.querySelector('.bc-desktop-logbook--row')?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })), 1));
    // The detail pane that is on screen: while the pane of the row opens, the page can still hold the previous pane (hidden, with its
    // own tab row); the first match of a selector was that one and the click went to a tab nobody sees.
    await waitFor(tab, () => [...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="equipment"]')].some((t) => !t.closest('.bc-pane-opening') && t.getBoundingClientRect().width > 0));
    await tab.run(() => ([...document.querySelectorAll('.bc-dive-detail [role="tab"][data-tab="equipment"]')].filter((t) => !t.closest('.bc-pane-opening') && t.getBoundingClientRect().width > 0).pop()?.click(), 1));
    await waitFor(tab, () => !!document.querySelector('[data-card="kit"]') && !!document.querySelector('[data-card="other-gear"]'));
    await sleep(600);
    let s = await tab.run(read);
    if (want === 2) {
      expect(`desktop ${width}: two columns, Kit, Ordinateurs and Lest at the left, Protection and Autre équipement at the right, 14 px apart, equal, aligned at the top`, { columns: 2, left: 'kit,computers,weights', right: 'protection,other-gear', gap: 14, topsAligned: true, equalWidths: true, wide: true }, { ...s, wide: s.pane >= 900 });
      await tab.run(() => (document.querySelector('.bc-desktop-dive-fields--hint')?.scrollIntoView({ block: 'start' }), 1));
      await sleep(300);
      await snap(tab, `desktop-${width}`);

      // The handle, moved with its arrow keys 16 px at a time (a drag in headless Chrome does not reach the pointer capture):
      // to the right until the pane is under 900 px, then back. At each step the columns follow the pane.
      const press = async (key) => {
        await tab.run((k) => {
          const handle = /** @type {HTMLElement} */ (document.querySelector('.bc-desktop-logbook--handle'));
          handle.focus();
          handle.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
          return 1;
        }, key);
        await sleep(250);
        return tab.run(read);
      };
      /** @type {{pane: number, columns: number}[]} */
      const steps = [];
      for (let i = 0; i < 20; i++) {
        s = await press('ArrowRight');
        steps.push({ pane: s.pane, columns: s.columns });
        if (s.pane < 860) break;
      }
      const narrowed = steps[steps.length - 1];
      for (let i = 0; i < 20; i++) {
        s = await press('ArrowLeft');
        steps.push({ pane: s.pane, columns: s.columns });
        if (s.pane > 940) break;
      }
      const wrong = steps.filter((x) => x.columns !== (x.pane >= 900 ? 2 : 1));
      expect('desktop: dragging the handle switches between one and two columns at 900 px of dive pane', { crossed: true, back: true, wrong: '' }, { crossed: narrowed.pane < 900 && narrowed.columns === 1, back: s.pane >= 900 && s.columns === 2, wrong: wrong.map((x) => `${x.pane}:${x.columns}`).join(' '), steps: steps.map((x) => `${x.pane}:${x.columns}`).join(' ') });
      await tab.run(async () => {
        const desk = await import('/src/lib/desktop-logbook.svelte.js');
        desk.setTableWidth(null);
        return 1;
      });
    } else {
      expect(`desktop ${width}: one column in the order Kit, Ordinateurs, Protection, Lest, Autre équipement`, { columns: 1, order: 'kit,computers,protection,weights,other-gear', narrow: true }, { ...s, narrow: s.pane < 900 });
      await tab.run(() => (document.querySelector('.bc-desktop-dive-fields--hint')?.scrollIntoView({ block: 'start' }), 1));
      await sleep(300);
      await snap(tab, `desktop-${width}`);
    }
    await tab.run(() => window.__benthicPlusAccount({ signedIn: false, subscribed: false }));
    tab.ws.close();
  }

  // --- iPad ---------------------------------------------------------------------------------------------------------
  for (const [name, width, height, want] of [
    ['13-landscape', 1366, 1024, 2],
    ['11-landscape', 1194, 834, 1],
    ['13-portrait', 1024, 1366, 1],
    ['11-portrait', 834, 1194, 1],
  ]) {
    console.log(`iPad ${name}, ${width}x${height}: the Équipement tab in ${want === 2 ? 'two columns' : 'one column'}`);
    const tab = await openTab(width, height, true, false, false, { theme: 'ios' });
    await closeOtherTabs?.(tab.targetId);
    await tab.send('Page.bringToFront');
    await tab.run(() => window.__benthicPlusAccount({ signedIn: true, subscribed: true, email: 'diver@benthic.test' }));
    await waitFor(tab, () => !!document.querySelector('#view-logbook > .page-master a[href^="/dives/"]'));
    await sleep(1200);
    await tab.run(() => {
      const links = [...document.querySelectorAll('#view-logbook > .page-master a[href^="/dives/"]')];
      /** @type {HTMLElement|undefined} */ (links.find((a) => /Memphr/.test(a.textContent ?? '')) ?? links[0])?.click();
      return 1;
    });
    await waitFor(tab, () => !!document.querySelector('#view-logbook > .page-current.bc-dive-detail .bc-desktop-dive-fields'));
    await sleep(1000);
    await tab.run(() => (document.querySelector('#view-logbook > .page-current.bc-dive-detail [role="tab"][data-tab="equipment"]')?.click(), 1));
    await waitFor(tab, () => !!document.querySelector('#view-logbook > .page-current.bc-dive-detail [data-card="other-gear"]'));
    await sleep(800);
    const s = await tab.run(read);
    if (want === 2) {
      expect(`iPad ${name}: two columns, Kit, Ordinateurs and Lest at the left, Protection and Autre équipement at the right, 24 pt apart, aligned at the top, 1040 pt at most`, { columns: 2, left: 'kit,computers,weights', right: 'protection,other-gear', gap: 24, topsAligned: true, equalWidths: true, max: true }, { ...s, max: s.content <= 1040 });
      expect(`iPad ${name}: the tab row as wide as the two columns and at their left edge`, { tabsWide: true, tabsAligned: true }, { ...s, tabsWide: Math.abs(s.tabsWidth - s.content) <= 1, tabsAligned: Math.abs(s.tabsLeft - s.contentLeft) <= 1 });
      await snap(tab, `ipad-${name}`);
      await tab.run(() => (document.querySelector('#view-logbook > .page-current.bc-dive-detail [role="tab"][data-tab="info"]')?.click(), 1));
      await sleep(800);
      const info = await tab.run(() => {
        const page = document.querySelector('#view-logbook > .page-current.bc-dive-detail');
        const pr = page?.getBoundingClientRect();
        const r = page?.querySelector('.bc-dive-detail--tabs')?.getBoundingClientRect();
        return { width: Math.round(r?.width ?? 0), centred: !!r && !!pr && Math.abs(r.left - pr.left - (pr.right - r.right)) <= 2 };
      });
      expect(`iPad ${name}: back on Informations, the tab row in its centred 640 pt column`, { narrow: true, centred: true }, { ...info, narrow: info.width <= 640 });
    } else {
      expect(`iPad ${name}: one column of 640 pt at most, the tab row too, Kit, Ordinateurs, Lest, Protection, Autre équipement`, { columns: 1, order: 'kit,computers,weights,protection,other-gear', column: true, tabs: true }, { ...s, column: s.fields <= 640, tabs: s.tabsWidth <= 640 });
      await snap(tab, `ipad-${name}`);
    }
    await tab.run(() => window.__benthicPlusAccount({ signedIn: false, subscribed: false }));
    tab.ws.close();
  }
}
