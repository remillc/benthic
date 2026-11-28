// SPDX-License-Identifier: GPL-2.0
// The account menu on a tablet and on the desktop (to-do #212), run by tests/e2e/navigation.mjs (`--account-menu-only`):
// the menu is as wide as its longest text, so every text holds on one line, and it stays inside the window.
// With BC_SHOTS=<folder>: a screenshot of each.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function accountMenuWidthFlows(h) {
  const { openTab, sleep, settled, expect, shot } = h;
  for (const [label, desktop, selector] of [['tablet', false, '.sheet-modal.bc-account-sheet.modal-in'], ['desktop', true, '.bc-desktop-account']]) {
    console.log(`Account menu, ${label} 1280x800: every text on one line`);
    const tab = await openTab(1280, 800, false, false, desktop, { theme: 'md' });
    await settled(tab, `account menu, ${label}: logbook at start`, desktop ? {} : { split: true });
    await tab.run(() => (document.querySelector('.bc-account-avatar--rail, .bc-account-avatar')?.click(), 1));
    for (let i = 0; i < 40 && !(await tab.run((s) => !!document.querySelector(s), selector)); i++) await sleep(100);
    await sleep(600);
    // The test account's texts are short: one row's text is made as long as a real one that wrapped on the tablet
    // (« Revenir à une version du carnet ou d’une plongée », a longer sync line), so the rule is tested, not the data.
    await tab.run((s) => {
      const menu = document.querySelector(s);
      const row = [...(menu?.querySelectorAll('.item-title, .item-text, .item-subtitle, span, div') ?? [])]
        .filter((e) => e.children.length === 0 && e.textContent.trim().length > 6 && e.getClientRects().length).pop();
      if (row) row.textContent = `${row.textContent.trim()} — revenir à une version du carnet ou d’une plongée`;
      return 1;
    }, selector);
    await sleep(300);
    const read = await tab.run((s) => {
      const menu = document.querySelector(s);
      if (!menu) return { open: false };
      // Every text of the menu: the lines its characters take (a Range's boxes, one per line it spans).
      const walker = document.createTreeWalker(menu, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
      const wrapped = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (!el || !el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
        if (tops.size > 1) wrapped.push(n.textContent.trim().slice(0, 40));
      }
      const r = menu.getBoundingClientRect();
      return { open: true, wrapped: wrapped.join(' | '), inside: r.left >= 0 && r.right <= innerWidth + 0.5, width: Math.round(r.width) };
    }, selector);
    expect(`account menu, ${label}: every text holds on one line, inside the window`, { open: true, wrapped: '', inside: true }, read);
    if (process.env.BC_SHOTS) await shot(tab, `account-menu-${label}`);
    tab.ws.close();
  }
}
