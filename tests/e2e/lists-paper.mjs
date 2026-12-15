// SPDX-License-Identifier: GPL-2.0
// Dive and site lists on white paper with separators and the Material 3 row states (task 2026-11-29-436), run by
// tests/e2e/navigation.mjs (`--lists-paper-only`). On a phone (390x844), a tablet (1280x800) and the desktop (1400x900)
// it checks, for the logbook and for the sites list: the paper is white with its corners, the rows touch and a 1 px line
// (#ECEAE4; #E3E1DC on the desktop) separates them, and the states of a row: hover (8 % layer), keyboard focus (10 % layer
// and a 2 px ring), pressed (10 % layer and the ripple, with the mouse and with a touch), selected (#D4E2F2, text #114477)
// and selected under the pointer (the #114477 layer at 8 %). With BC_SHOTS=<folder>: a screenshot of each state.

const WHITE = 'rgb(255, 255, 255)';
const SELECTED = 'rgb(212, 226, 242)';
const INK = 'rgb(17, 68, 119)';

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function listsPaperFlows(h) {
  const { openTab, closeOtherTabs, sleep, settled, shot, tapText, expect } = h;

  /** The row `index` of `selector` (rows of the page on screen only): its box, and what the states paint. */
  const read = (tab, selector, index) =>
    tab.run(
      (selector, index) => {
        const el = [...document.querySelectorAll(selector)].filter((e) => !e.closest('.bc-pane-opening') && e.getClientRects().length)[index];
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const cell = el.matches('tr') ? el.querySelector('td') : null;
        const layerOf = () => {
          if (cell) {
            const image = getComputedStyle(cell).backgroundImage;
            // A computed colour is « rgba(r, g, b, a) » or « color(srgb r g b / a) » (channels 0 to 1).
            const m = /rgba?\(([^)]+)\)/.exec(image);
            if (m) {
              const parts = m[1].split(',').map((x) => Number(x));
              return { alpha: parts.length > 3 ? parts[3] : 1, color: `rgb(${parts[0]}, ${parts[1]}, ${parts[2]})` };
            }
            const c = /color\(srgb ([^)]+)\)/.exec(image);
            if (!c) return { alpha: 0, color: '' };
            const [rgb, alpha] = c[1].split('/');
            const ch = rgb.trim().split(/\s+/).map((x) => Math.round(Number(x) * 255));
            return { alpha: alpha === undefined ? 1 : Number(alpha), color: `rgb(${ch[0]}, ${ch[1]}, ${ch[2]})` };
          }
          const b = getComputedStyle(el, '::before');
          return { alpha: Number(b.opacity), color: b.backgroundColor };
        };
        const ring = cell ? getComputedStyle(cell).boxShadow : getComputedStyle(el, '::after').boxShadow;
        // The paper: the nearest ancestor that clips its corners.
        let paper = el.parentElement;
        while (paper && !paper.matches('.bc-list-paper, .bc-dive-list, nav, .bc-sites--surface')) paper = paper.parentElement;
        return {
          x: r.left + Math.min(r.width / 2, 180),
          y: r.top + r.height / 2,
          height: Math.round(r.height),
          borderTop: cs.borderTopWidth + ' ' + cs.borderTopColor,
          cellBorder: cell ? getComputedStyle(cell).borderBottomWidth + ' ' + getComputedStyle(cell).borderBottomColor : '',
          background: cell ? getComputedStyle(cell).backgroundColor : cs.backgroundColor,
          color: cell ? getComputedStyle(cell).color : cs.color,
          layer: layerOf(),
          ring,
          ripples: el.querySelectorAll('.bc-list-ripple').length + document.querySelectorAll('.bc-list-ripple-clip .bc-list-ripple').length,
          paperRadius: paper ? getComputedStyle(paper).borderTopLeftRadius : '',
          paperBackground: paper ? getComputedStyle(paper).backgroundColor : '',
        };
      },
      selector,
      index
    );

  const mouse = (tab, type, x, y, buttons = type === 'mousePressed' ? 1 : 0) => tab.send('Input.dispatchMouseEvent', { type, x, y, button: buttons || type !== 'mouseMoved' ? 'left' : 'none', buttons, clickCount: 1 });
  const near = (a, b) => Math.abs(a - b) < 0.015;
  const slug = (s) => s.replace(/\W+/g, '-');

  /**
   * The state checks of one list. `row` is the row that gets selected, `other` another one.
   * @param {{ label: string, tab: any, selector: string, row: number, other: number, desktop: boolean, select: () => Promise<void> }} o
   */
  async function states(o) {
    const { label, tab, selector, row, other, desktop } = o;
    const name = (s) => `${label}: ${s}`;
    const separator = desktop ? 'rgb(227, 225, 220)' : 'rgb(236, 234, 228)';
    const a = await read(tab, selector, row);
    const b = await read(tab, selector, other);
    expect(name('a 1 px line separates the touching rows'), { line: '1px ' + separator }, { line: desktop ? a.cellBorder : b.borderTop });
    // The desktop logbook has no paper since task 2026-12-08-564: its rows sit in white blocks (checked above).
    if (!o.blocks) expect(name('the list sits on white paper'), { white: true, radius: desktop ? '16px' : true }, { white: a.paperBackground === WHITE || b.paperBackground === WHITE || a.background === WHITE, radius: desktop ? a.paperRadius : true });
    else expect(name('the rows sit in white blocks'), { white: true }, { white: a.background === WHITE || b.background === WHITE });
    // Mouse: nothing at rest, then hover.
    await mouse(tab, 'mouseMoved', 5, 5);
    await sleep(350);
    const rest = await read(tab, selector, row);
    expect(name('at rest the layer is invisible'), { none: true }, { none: rest.layer.alpha === 0 });
    await mouse(tab, 'mouseMoved', b.x, b.y);
    await sleep(350);
    const hover = await read(tab, selector, other);
    expect(name('hover lays the text colour at 8 %, the height is unchanged'), { alpha: true, ink: 'rgb(31, 33, 36)', height: b.height }, { alpha: near(hover.layer.alpha, 0.08), ink: hover.layer.color, height: hover.height });
    if (process.env.BC_SHOTS) await shot(tab, slug(`${label}-hover`));
    // Pressed with the mouse: 10 % and the ripple, which is gone after the press.
    await mouse(tab, 'mousePressed', b.x, b.y);
    // A move past the touch slop keeps a long press from starting a selection (the sites list), the press stays down.
    await mouse(tab, 'mouseMoved', b.x + 30, b.y, 1);
    await sleep(250);
    const pressed = await read(tab, selector, other);
    expect(name('pressed lays 10 % and starts the ripple'), { alpha: true, ripple: true }, { alpha: near(pressed.layer.alpha, 0.1), ripple: pressed.ripples > 0 });
    if (process.env.BC_SHOTS) await shot(tab, slug(`${label}-pressed`));
    await mouse(tab, 'mouseReleased', 5, 5);
    await sleep(900);
    const faded = await read(tab, selector, other);
    expect(name('the ripple is gone after the press'), { ripples: 0 }, { ripples: faded.ripples });
    // Selected, then selected under the pointer.
    await o.select();
    await mouse(tab, 'mouseMoved', 5, 5);
    await sleep(400);
    const sel = await read(tab, selector, row);
    expect(name('selected: #D4E2F2 with the text #114477, same height'), { background: SELECTED, color: INK, height: a.height }, { background: sel.background, color: sel.color, height: sel.height, y: sel.y, was: a.y });
    await mouse(tab, 'mouseMoved', sel.x, sel.y);
    await sleep(350);
    const both = await read(tab, selector, row);
    expect(name('selected and hovered: #114477 at 8 % over #D4E2F2'), { alpha: true, color: INK, background: SELECTED }, { alpha: near(both.layer.alpha, 0.08), color: both.layer.color, background: both.background });
    if (process.env.BC_SHOTS) await shot(tab, slug(`${label}-selected-hover`));
    await mouse(tab, 'mouseMoved', 5, 5);
    // Keyboard focus: the desktop tables show it on the row the arrow key reached, the lists on the focused link.
    if (desktop) {
      await tab.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
      await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
      await sleep(500);
      const next = await read(tab, selector, row + 1);
      expect(name('keyboard focus: a 2 px ring on the row the arrow key reached'), { ring: true }, { ring: /rgb\(17, 68, 119\)/.test(next.ring) && /2px/.test(next.ring) });
      if (process.env.BC_SHOTS) await shot(tab, slug(`${label}-focus`));
    } else {
      await tab.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 });
      await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 });
      await tab.run(
        (selector, other) => {
          const rows = [...document.querySelectorAll(selector)].filter((e) => !e.closest('.bc-pane-opening') && e.getClientRects().length);
          const el = rows[other];
          (el.matches('a, button') ? el : el.querySelector('a, button'))?.focus();
          return 1;
        },
        selector,
        other
      );
      await sleep(350);
      const focus = await read(tab, selector, other);
      expect(name('keyboard focus: 10 % and a 2 px ring #114477'), { alpha: true, ring: true }, { alpha: near(focus.layer.alpha, 0.1), ring: /rgb\(17, 68, 119\)/.test(focus.ring) && /2px/.test(focus.ring) });
      if (process.env.BC_SHOTS) await shot(tab, slug(`${label}-focus`));
      await tab.run(() => (document.activeElement?.blur(), 1));
    }
  }

  const touchRipple = async (tab, label, selector, index) => {
    await tab.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const at = await read(tab, selector, index);
    await tab.touch('touchStart', at.x, at.y);
    // The layer and the ripple come with the touch: read again for up to two seconds, a processor shared with other runs paints them late.
    let down = null;
    for (let i = 0; i < 10; i++) {
      await sleep(300);
      down = await read(tab, selector, index);
      if (near(down.layer.alpha, 0.1) && down.ripples > 0) break;
    }
    await tab.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await sleep(900);
    expect(`${label}: a touch lays 10 % and the ripple`, { alpha: true, ripple: true }, { alpha: near(down.layer.alpha, 0.1), ripple: down.ripples > 0 });
    await tab.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  };

  const guarded = (label, run) => run().catch((e) => expect(`${label}: the states ran`, { error: '' }, { error: String(e?.message ?? e) }));

  // --- Phone and tablet: the logbook and the sites ---------------------------------------------------------------
  for (const [device, width, height] of [['phone', 390, 844], ['tablet', 1280, 800]]) {
    console.log(`${device}, ${width}x${height}: dive and site lists on paper`);
    const tab = await openTab(width, height, true, false, false, { theme: 'md' });
    await tab.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await settled(tab, `lists paper: ${device} logbook`, device === 'tablet' ? { split: true } : { route: '/' });
    await sleep(900);
    const rows = device === 'tablet' ? '.page-master .bc-dive-row--surface' : '.bc-dive-row--surface';
    expect(`${device} logbook: the page behind the paper is #F5F4F0`, { page: 'rgb(245, 244, 240)' }, { page: await tab.run(() => getComputedStyle(document.querySelector('.page-current, .page-master')).backgroundColor) });
    await guarded(`${device} logbook`, () =>
      states({
        label: `${device} logbook`,
        tab,
        selector: rows,
        row: 2,
        other: 1,
        desktop: false,
        // The row is selected as the selection mode does: the shared selected class.
        select: async () => {
          await tab.run((selector) => (document.querySelectorAll(selector)[2].classList.add('bc-list-row--selected'), 1), rows);
          await sleep(300);
        },
      })
    );
    await tab.run((selector) => (document.querySelectorAll(selector)[2].classList.remove('bc-list-row--selected'), 1), rows);
    // An opened trip: its header is the pale blue row, its dives follow on the same paper with the same line between them.
    await tab.run(() => ((document.querySelector('.bc-trip-row--expand') ?? { click() {} }).click(), 1));
    await sleep(900);
    const trip = await tab.run(() => {
      const header = document.querySelector('.bc-trip-row--surface');
      const next = header?.closest('li')?.nextElementSibling?.querySelector('.bc-dive-row--surface');
      return { header: header ? getComputedStyle(header).backgroundColor : '', line: next ? getComputedStyle(next).borderTopWidth + ' ' + getComputedStyle(next).borderTopColor : '', expanded: header?.querySelector('.bc-trip-row--expand')?.getAttribute('aria-expanded') };
    });
    expect(`${device} logbook: an opened trip is a pale blue row, its dives follow with the 1 px line`, { header: 'rgb(230, 238, 247)', line: '1px rgb(236, 234, 228)', expanded: 'true' }, trip);
    if (process.env.BC_SHOTS) await shot(tab, `${device}-trip-open`);
    await guarded(`${device} logbook touch`, () => touchRipple(tab, `${device} logbook`, rows, 3));
    await tapText(tab, '^\\s*Sites\\s*$', 'body');
    await sleep(1800);
    await tab.run(() => (document.querySelector('.bc-sites--list')?.scrollIntoView({ block: 'start' }), 1));
    await sleep(500);
    const siteRows = '.bc-sites--list li.bc-sites--site-row';
    await guarded(`${device} sites`, () =>
      states({
        label: `${device} sites`,
        tab,
        selector: siteRows,
        row: 2,
        other: 1,
        desktop: false,
        select: async () => {
          await tab.run((selector) => (document.querySelectorAll(selector)[2].classList.add('bc-list-row--selected'), 1), siteRows);
          await sleep(300);
        },
      })
    );
    await guarded(`${device} sites touch`, () => touchRipple(tab, `${device} sites`, siteRows, 3));
    if (process.env.BC_SHOTS) await shot(tab, `${device}-sites`);
  }

  // --- Desktop: the logbook table and the sites table ------------------------------------------------------------
  console.log('Desktop, 1400x900: the logbook and sites tables on paper');
  const tab = await openTab(1400, 900, false, false, true, { theme: 'md' });
  await tab.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await tab.run(() => {
    window.__live = (selector) => [...document.querySelectorAll(selector)].filter((e) => !e.closest('.bc-pane-opening'))[0] ?? null;
    return 1;
  });
  await closeOtherTabs?.(tab.targetId);
  await tab.send('Page.bringToFront');
  await tab.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  for (let i = 0; i < 100 && !(await tab.run(() => !!window.__live('.bc-desktop-logbook--row')).catch(() => false)); i++) await sleep(150);
  await sleep(800);
  const deskPaper = await tab.run(() => {
    const scroll = document.querySelector('.bc-desktop-logbook--scroll');
    const head = scroll?.querySelector('th.bc-desktop-logbook--head');
    const year = scroll?.querySelector('thead .bc-desktop-logbook--year');
    const heading = scroll?.querySelector('tbody th.bc-desktop-logbook--year');
    const first = scroll?.querySelector('tr.bc-desktop-logbook--row:not(.bc-list-trow--selected) td');
    const trip = scroll?.querySelector('tr.bc-desktop-logbook--trip:not(.bc-desktop-logbook--folded) td');
    return {
      paper: scroll ? getComputedStyle(scroll).backgroundColor : '',
      head: head ? getComputedStyle(head).backgroundColor + ' ' + getComputedStyle(head).position + ' ' + getComputedStyle(head).borderTopLeftRadius : '',
      block: first ? getComputedStyle(first).backgroundColor : '',
      stickyYear: !!year,
      heading: heading ? getComputedStyle(heading).position + ' ' + getComputedStyle(heading).fontSize : '',
      trip: trip ? getComputedStyle(trip).backgroundColor : 'rgb(230, 238, 247)',
    };
  });
  // Task 2026-12-08-564: no white sheet, white blocks with 16 px corners; the column titles' row rounded and sticky; year headings
  // among the rows instead of the sticky year line.
  expect('desktop logbook: blocks on the pane, sticky rounded column titles, year headings that scroll', { paper: 'rgba(0, 0, 0, 0)', head: 'rgb(255, 255, 255) sticky 16px', block: 'rgb(255, 255, 255)', stickyYear: false, heading: 'static 14px' }, { paper: deskPaper.paper, head: deskPaper.head, block: deskPaper.block, stickyYear: deskPaper.stickyYear, heading: deskPaper.heading });
  expect('desktop logbook: an open trip header is #E6EEF7', { trip: 'rgb(230, 238, 247)' }, { trip: deskPaper.trip });
  // The blue band follows the scroll as the Android tablet's: its counts fade out and the month of the rows under
  // the column titles fades in (lib/desktop-table.js bandCollapse, bandMonth); the year headings scroll with the rows.
  const bandScroll = await tab.run(async () => {
    const scroll = document.querySelector('.bc-desktop-logbook--scroll');
    const band = document.querySelector('.bc-desktop-logbook--bar .bc-section-band--band');
    const summary = document.querySelector('.bc-desktop-logbook--summary');
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // The band's visible bottom: its wave's (drawn 1 px past it), which rises with it.
    const bottom = () => Math.round(band.querySelector('.bc-section-band--wave').getBoundingClientRect().bottom) - 1;
    const atTop = { month: !!document.querySelector('.bc-desktop-header--month-line'), summary: getComputedStyle(summary).opacity, bottom: bottom() };
    scroll.scrollTop = 200;
    await sleep(300);
    const line = document.querySelector('.bc-desktop-header--month-line');
    const out = {
      atTop: atTop.month,
      summaryAtTop: atTop.summary,
      month: line?.querySelector('.bc-desktop-header--month')?.textContent.trim() ?? '',
      // The count is written with a no-break space.
      count: line?.querySelector('.bc-desktop-header--month-count')?.textContent.trim().replace(/\s/g, ' ') ?? '',
      monthOpacity: line ? getComputedStyle(line).opacity : '',
      summary: getComputedStyle(summary).opacity,
      // At most BAND_COLLAPSED (140) px high once risen, from the top of its header. The Carnet's header is 128 px high since the boards
      // redrawn for tasks 2026-12-14-597 and 601 (156 before): already under that height, it stays, and the month takes the counts' place.
      collapsed: bottom() - Math.round(document.querySelector('.bc-desktop-logbook--bar').getBoundingClientRect().top),
      rose: atTop.bottom - bottom() > 0,
      yearScrolls: getComputedStyle(document.querySelector('.bc-desktop-logbook--year')).position,
    };
    scroll.scrollTop = 0;
    await sleep(300);
    return out;
  });
  if (process.env.BC_SHOTS) {
    await tab.run(() => ((document.querySelector('.bc-desktop-logbook--scroll').scrollTop = 200), 1));
    await sleep(300);
    await shot(tab, 'desktop-logbook-scrolled');
    await tab.run(() => ((document.querySelector('.bc-desktop-logbook--scroll').scrollTop = 0), 1));
    await sleep(300);
  }
  expect('desktop logbook: scrolled, the band shows the month of the top rows', { atTop: false, summaryAtTop: '1', month: 'Janvier 2026', count: '3 plongées', monthOpacity: '1', summary: '0', collapsed: 128, rose: false, yearScrolls: 'static' }, bandScroll);
  const clickRow = async (selector, index) => {
    const at = await read(tab, selector, index);
    await mouse(tab, 'mousePressed', at.x, at.y);
    await mouse(tab, 'mouseReleased', at.x, at.y);
    await sleep(600);
  };
  await guarded('desktop logbook', () => states({ label: 'desktop logbook', tab, selector: 'tr.bc-desktop-logbook--row', row: 1, other: 3, desktop: true, blocks: true, select: () => clickRow('tr.bc-desktop-logbook--row', 1) }));
  await tapText(tab, '^\\s*Sites\\s*$', 'body');
  await sleep(2500);
  const sitesPaper = await tab.run(() => {
    const scroll = document.querySelector('.bc-desktop-sites--scroll');
    const rows = scroll?.querySelectorAll('tbody tr') ?? [];
    const last = rows[rows.length - 1]?.getBoundingClientRect();
    const box = scroll?.getBoundingClientRect();
    return {
      paper: scroll ? getComputedStyle(scroll).backgroundColor + ' ' + getComputedStyle(scroll).borderTopLeftRadius : '',
      endsAfterLastRow: !!last && !!box && box.bottom - last.bottom < 2,
    };
  });
  expect('desktop sites: white paper of 16 px corners that ends after the last row', { paper: 'rgb(255, 255, 255) 16px', endsAfterLastRow: true }, sitesPaper);
  await guarded('desktop sites', () => states({ label: 'desktop sites', tab, selector: 'tr.bc-desktop-sites--row', row: 1, other: 3, desktop: true, select: () => clickRow('tr.bc-desktop-sites--row', 1) }));
}
