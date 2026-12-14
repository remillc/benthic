// SPDX-License-Identifier: GPL-2.0
// The blue header of the desktop's first column (task 2026-11-29-435), run by tests/e2e/navigation.mjs
// (`--desktop-header-only`). On Carnet, Sites, Statistiques and Outils: one shared header (<DesktopHeader>, the tablet's
// SectionBand) on top of the first column only, the right pane going up to the top; no grey bar left. Its wave keeps the
// same wavelength whatever the column width (320, 560 and 720 px). Réglages has no such header. With BC_SHOTS=<folder>:
// a screenshot of each section.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function desktopHeaderFlows(h) {
  const { openTab, sleep, expect, tapText, shot } = h;
  console.log('Desktop, 1400x900: the first column\'s header on each section');
  const tab = await openTab(1400, 900, false, false, true, { theme: 'md' });
  const waitFor = async (check) => {
    for (let i = 0; i < 100; i++) {
      if (await tab.run(check).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  await waitFor(() => !!document.querySelector('.bc-desktop-logbook--row'));

  /** What the header of the page in use is, and where it sits against the right pane. */
  const read = (page) =>
    tab.run((page) => {
      const root = document.querySelector(`.page-current .${page}, .${page}`);
      const head = root?.querySelector('.bc-desktop-header');
      const band = head?.querySelector('.bc-section-band--desktop');
      const wave = head?.querySelector('.bc-section-band--wave-tiled');
      const box = head?.getBoundingClientRect();
      const frame = root?.getBoundingClientRect();
      const colour = (el) => (el ? getComputedStyle(el).color : '');
      const title = head?.querySelector('.bc-desktop-header--title');
      return {
        header: !!head,
        band: !!band,
        gradient: !!band && /radial-gradient/.test(getComputedStyle(band).backgroundImage),
        tiled: !!wave && /repeat-x|repeat no-repeat|repeat/.test(getComputedStyle(wave).maskRepeat || getComputedStyle(wave).webkitMaskRepeat || ''),
        waveTile: wave ? getComputedStyle(wave).maskSize || getComputedStyle(wave).webkitMaskSize : '',
        white: colour(title) === 'rgb(255, 255, 255)',
        // The right pane goes up to the top: at the window's right edge, under the header's top, there is no header.
        columnOnly: !!box && box.right < innerWidth - 300 && !document.elementFromPoint(innerWidth - 60, Math.max(2, box.top + 8))?.closest('.bc-desktop-header'),
        top: box ? Math.round(box.top - frame.top) : -1,
        // Every control of the row is inside the header (nothing pushed out at the right).
        fits: !!head && [...head.querySelectorAll('.bc-desktop-header--row button, .bc-desktop-header--row label')].every((e) => e.getBoundingClientRect().right <= box.right + 0.5),
        rects: head ? [...head.querySelectorAll('.bc-desktop-header--row > *')].map((e) => `${e.className.split(' ')[0]}:${Math.round(e.getBoundingClientRect().left)}-${Math.round(e.getBoundingClientRect().right)}`).join(' ') + ` box:${Math.round(box.left)}-${Math.round(box.right)}` : '',
        height: box ? Math.round(box.height) : 0,
        oldBar: !!root?.querySelector(`.${page}--bar:not(.bc-desktop-header)`),
      };
    }, page);

  const sections = [
    ['Carnet', 'bc-desktop-logbook', null],
    ['Sites', 'bc-desktop-sites', 'sites'],
    ['Statistiques', 'bc-desktop-statistics', 'statistics'],
    ['Outils', 'bc-desktop-tools', 'tools'],
  ];
  for (const [label, page, name] of sections) {
    await tapText(tab, `^\s*${label}\s*$`, 'body');
    await waitFor((page) => !!document.querySelector(`.${page} .bc-desktop-header`), page).catch(() => false);
    await sleep(1200);
    const r = await read(page);
    expect(`${label}: the shared band header, white title, on the first column only, no grey bar`, { header: true, band: true, gradient: true, tiled: true, white: true, columnOnly: true, fits: true, oldBar: false }, { header: r.header, band: r.band, gradient: r.gradient, tiled: r.tiled, white: r.white, columnOnly: r.columnOnly, fits: r.fits, oldBar: r.oldBar });
    if (!r.fits) console.log('   ', r.rects);
    // The mock-ups measure 128 (Carnet: a 72 px row with the plain heading and two summary lines, since the boards redrawn on 14 December 2026 for
    // tasks 597 and 601; 156 with the « Mon carnet ▾ » pill), 128 (Sites), 134 (Statistiques, Outils on one summary line):
    // 4 px above the row, 52 px under it for the dive profile and the wave. A few px for the fonts.
    const mock = { Carnet: 128, Sites: 128, Statistiques: 134, Outils: 134 }[label];
    expect(`${label}: the header is as high as the mock-up (${mock} px, within 8 px)`, "ok", Math.abs(r.height - mock) <= 8 ? "ok" : `${r.height} px`);
    expect(`${label}: the wave is one 400 px tile repeated (a wave every 200 px), not stretched`, '400px 18px', r.waveTile);
    if (process.env.BC_SHOTS) await shot(tab, `desktop-header-${name ?? 'logbook'}`);
  }

  // The same wave at three column widths: the tile does not change with the header's width.
  await tapText(tab, '^\s*Sites\s*$', 'body');
  await sleep(800);
  for (const width of [320, 560, 720]) {
    const tile = await tab.run((width) => {
      const head = document.querySelector('.bc-desktop-sites .bc-desktop-header');
      const wave = head.querySelector('.bc-section-band--wave-tiled');
      const list = head.closest('.bc-desktop-sites--list');
      list.style.width = `${width}px`;
      list.style.minWidth = `${width}px`;
      list.style.maxWidth = `${width}px`;
      return new Promise((resolve) => setTimeout(() => resolve({ header: Math.round(head.getBoundingClientRect().width), size: getComputedStyle(wave).maskSize || getComputedStyle(wave).webkitMaskSize }), 200));
    }, width);
    expect(`the wave's tile at a header ${width} px wide`, { header: width, size: '400px 18px' }, tile);
    if (process.env.BC_SHOTS) await shot(tab, `desktop-header-wave-${width}`);
  }
  // Carnet (tasks 2026-11-29-438 and -439): the summary on two lines under the pill, 8 px more room under the pill, the header
  // grown to fit, nothing covered; at 520 and 720 px of column.
  await tapText(tab, '^\s*Carnet\s*$', 'body');
  await waitFor(() => !!document.querySelector('.bc-desktop-logbook .bc-desktop-header'));
  await sleep(800);
  for (const width of [520, 720]) {
    const r = await tab.run((width) => {
      const head = document.querySelector('.bc-desktop-logbook .bc-desktop-header');
      const col = head.closest('.bc-desktop-logbook--list') ?? head.parentElement;
      for (const el of [col, head]) {
        el.style.width = `${width}px`;
        el.style.minWidth = `${width}px`;
        el.style.maxWidth = `${width}px`;
      }
      return new Promise((resolve) =>
        setTimeout(() => {
          const lines = [...head.querySelectorAll('.bc-desktop-logbook--summary')];
          const title = head.querySelector('.bc-desktop-logbook--title')?.getBoundingClientRect();
          const box = head.getBoundingClientRect();
          const first = lines[0]?.getBoundingClientRect();
          const next = head.nextElementSibling?.getBoundingClientRect();
          resolve({
            lines: lines.map((l) => l.textContent.trim()),
            rows: lines.map((l) => Math.round(l.getBoundingClientRect().height)),
            colour: lines.map((l) => getComputedStyle(l).color),
            size: lines.map((l) => getComputedStyle(l).fontSize),
            gap: title && first ? Math.round(first.top - title.bottom) : -1,
            label: head.querySelector('.bc-desktop-logbook--title')?.textContent.trim(),
            inside: !!first && lines.every((l) => l.getBoundingClientRect().bottom <= box.bottom + 0.5),
            clear: !next || next.top >= box.bottom - 40,
          });
        }, 250),
      );
    }, width);
    expect(`Carnet at ${width} px: two summary lines, the second with a capital`, true, r.lines.length === 2 && /^\d+ /.test(r.lines[0]) && /·/.test(r.lines[0]) && /^[A-Z]/.test(r.lines[1]));
    expect(`Carnet at ${width} px: 13 px, #D4E2F2, one line each (no wrap)`, { size: '13px 13px', colour: 'rgb(212, 226, 242) rgb(212, 226, 242)', oneLine: true }, { size: r.size.join(' '), colour: r.colour.join(' '), oneLine: r.rows.every((h) => h < 26) });
    expect(`Carnet at ${width} px: 2 px between the title and the first line, as on the Mac (the pill of the logbook's menu left with task 2026-12-14-597)`, 2, r.gap);
    expect(`Carnet at ${width} px: the lines are inside the header, the list is not covered`, true, r.inside && r.clear);
    expect(`Carnet at ${width} px: the title reads « Mon carnet » for a logbook without a name`, 'Mon carnet', r.label);
    if (process.env.BC_SHOTS) await shot(tab, `desktop-header-carnet-${width}`);
  }

  // Sites: while searching, the line reads « n sites correspondent » (without the query) and the search box keeps its
  // width (Christian, 30 November 2026).
  await tab.run(() => document.querySelector('.bc-desktop-logbook--list')?.style.removeProperty('width'));
  await tapText(tab, '^\s*Sites\s*$', 'body');
  await sleep(900);
  const widths = [];
  const lines = [];
  for (const text of ['', 'a', 'lo', 'lock', 'zzzz']) {
    const r = await tab.run(async (text) => {
      const input = document.querySelector('.bc-desktop-sites--search input');
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(input, text);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 250));
      return {
        width: Math.round(document.querySelector('.bc-desktop-sites--search').getBoundingClientRect().width),
        line: document.querySelector('.bc-desktop-sites--summary')?.textContent.trim() ?? '',
      };
    }, text);
    widths.push(r.width);
    lines.push(r.line);
  }
  expect('Sites: the search box keeps its width while typing', 1, new Set(widths).size);
  expect('Sites: the count does not repeat the query', false, lines.some((l) => /«|»/.test(l)));
}
