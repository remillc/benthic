// SPDX-License-Identifier: GPL-2.0
// The phone's folding header, driven by a threshold of the scroll (Christian, 17 December 2026), run by
// tests/e2e/navigation.mjs (`--header-fold-only`) on the Logbook at 390x844, Android look, iPhone look and Android with
// « Remove animations »:
//  - under the fold threshold the header is fully unfolded (--p 0, the box as wide as its place in the band);
//  - past it, it folds by itself: no more scrolling, and after the animation it is the magnifier (--p 1, 48 px);
//  - a scroll stopped between the two thresholds keeps the state it has, folded or unfolded;
//  - back under the lower threshold it unfolds by itself;
//  - with « Remove animations » it jumps to the state on the next frame;
//  - a tap on the magnifier brings the list back to the top, unfolded, the cursor in the field.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function headerFoldFlows(h) {
  const { openTab, closeOtherTabs, sleep, expect } = h;

  /** The box, its state and the two thresholds of the page shown (the component's own measure: lib/header-fold.js). */
  const read = (tab) =>
    tab.run(() => {
      const page = document.querySelector('.view.tab-active .page-current.bc-logbook') ?? document.querySelector('.view.tab-active .page-current');
      const box = page?.querySelector('.bc-folding-search');
      const content = page?.querySelector('.page-content');
      const slot = page?.querySelector('.bc-folding-search--slot');
      const target = page?.querySelector('.bc-folding-search--target');
      if (!page || !box || !content || !slot || !target) return null;
      const pageBox = page.getBoundingClientRect();
      const slotBox = slot.getBoundingClientRect();
      const targetBox = target.getBoundingClientRect();
      const s = Math.max(0, content.scrollTop);
      const travel = Math.max(1, slotBox.top - pageBox.top + s + slotBox.height / 2 - (targetBox.top - pageBox.top + targetBox.height / 2));
      const b = box.getBoundingClientRect();
      return {
        p: Number(box.style.getPropertyValue('--p')),
        state: box.dataset.fold,
        folded: box.classList.contains('bc-folding-search--folded'),
        width: Math.round(b.width),
        slotWidth: Math.round(slotBox.width),
        scroll: s,
        fold: travel / 2,
        unfold: Math.max(0, travel / 2 - 20),
        focused: document.activeElement === box.querySelector('input'),
      };
    });
  const scrollTo = (tab, y) =>
    tab.run((y) => {
      const page = document.querySelector('.view.tab-active .page-current');
      const content = page?.querySelector('.page-content');
      content.scrollTop = y;
      content.dispatchEvent(new Event('scroll'));
      return content.scrollTop;
    }, y);
  const wait = async (tab, ms) => {
    await sleep(ms);
    return read(tab);
  };

  for (const [name, opts] of [
    ['Android', { theme: 'md' }],
    ['iPhone', { theme: 'ios' }],
    ['Android, Remove animations', { theme: 'md', reducedMotion: true }],
  ]) {
    console.log(`${name}, 390x844: the Logbook's header folds past a threshold of the scroll`);
    const tab = await openTab(390, 844, true, false, false, opts);
    try {
      await closeOtherTabs?.(tab.targetId);
      await sleep(800);
      const start = await read(tab);
      if (!start) {
        expect(`${name}: the Logbook has the folding header`, { found: true }, { found: false });
        continue;
      }
      expect(`${name}: at the top the header is unfolded`, { p: 0, state: 'unfolded', folded: false, width: start.slotWidth }, start);
      const { fold, unfold } = start;

      // Under the lower threshold, then between the two: still fully unfolded.
      await scrollTo(tab, unfold - 4);
      let got = await wait(tab, 700);
      expect(`${name}: under the threshold (${Math.round(got.scroll)} px) the header stays fully unfolded`, { p: 0, state: 'unfolded', width: got.slotWidth }, got);
      await scrollTo(tab, fold - 4);
      got = await wait(tab, 700);
      expect(`${name}: between the thresholds, coming from the top, it stays unfolded`, { p: 0, state: 'unfolded', width: got.slotWidth }, got);

      // Past the threshold: it folds by itself.
      await scrollTo(tab, fold + 6);
      const early = await wait(tab, 40);
      if (opts.reducedMotion) expect(`${name}: past the threshold it jumps to folded`, { p: 1, state: 'folded' }, early);
      else expect(`${name}: past the threshold the fold starts and is under way`, { state: 'folded', moving: true }, { ...early, moving: early.p > 0 && early.p < 1 });
      got = await wait(tab, 800);
      expect(`${name}: with no more scrolling it ends fully folded, the magnifier`, { p: 1, state: 'folded', folded: true, width: 48 }, got);

      // Back between the thresholds: still folded.
      await scrollTo(tab, (fold + unfold) / 2);
      got = await wait(tab, 700);
      expect(`${name}: between the thresholds, coming from below, it stays folded`, { p: 1, state: 'folded', folded: true }, got);

      // Under the lower threshold: it unfolds by itself.
      await scrollTo(tab, unfold - 4);
      const back = await wait(tab, 40);
      if (!opts.reducedMotion) expect(`${name}: under the lower threshold the unfold starts`, { state: 'unfolded', moving: true }, { ...back, moving: back.p > 0 && back.p < 1 });
      got = await wait(tab, 800);
      expect(`${name}: it ends fully unfolded`, { p: 0, state: 'unfolded', folded: false, width: got.slotWidth }, got);

      // Folded again, a tap on the magnifier: the top of the list, unfolded, the cursor in the field.
      await scrollTo(tab, fold + 200);
      await wait(tab, 800);
      const icon = await tab.run(() => {
        const r = document.querySelector('.view.tab-active .page-current .bc-folding-search')?.getBoundingClientRect();
        return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
      });
      if (icon) await tab.tapAt(icon.x, icon.y);
      got = await wait(tab, 1500);
      expect(`${name}: a tap on the magnifier brings back the top, unfolded, the cursor in the field`, { scroll: 0, p: 0, state: 'unfolded', focused: true }, got);
    } finally {
      tab.ws.close();
    }
  }
}
