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
      const title = head?.querySelector('.bc-desktop-header--title, .bc-logbook-selector--pill');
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
}
