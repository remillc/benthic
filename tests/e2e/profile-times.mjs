// SPDX-License-Identifier: GPL-2.0
// The row of entry and exit times under the dive profile (task 2026-11-30-456), run by tests/e2e/navigation.mjs
// (`--profile-times-only`): « Entrée hh:mm » starts at the left edge of the time axis's « 0 » label and « Sortie hh:mm »
// ends at the right edge of its last label, or at the plot's right edge (the exit) when that label sits further left,
// within 0.5 px, 15 px under the axis labels, inside the chart and clear of the
// labels and buttons around it; on a phone, a tablet and the desktop at several widths, and for short (5- and 10-minute
// ticks) and long dives and imperial units (the profile mounted alone with a sample dive stretched to that length).
// The plot ends at the exit (Christian, 9 December 2026): the axis and the curve end together, the last label is the last
// round step at or before the exit (« 60 min » for a 78-minute dive) and stays inside the chart; on every device the labels stay apart.
// The desktop draws the Android tablet's chart (task 2026-12-10-571, Christian, 10 December 2026; mock-up
// docs/mockups/bureau-carnet-profil-droite: « 0 20 40 60 »): the tablet's labels (every 20 min, 10 or 5 for short dives,
// the unit on the last one only), drawn at a fixed scale (the mock-up's), so SVG lengths are scaled to the screen here.
// With BC_SHOTS=<folder>: a screenshot of each device.

/** In the page: the row and the axis labels of the last visible profile (or of the one under `scope`). */
function measureRow(scope, minutes) {
  const svgs = [...document.querySelectorAll(scope ?? '.bc-dive-profile--frame svg')].filter((s) => s.getClientRects().length && s.getBoundingClientRect().width > 0 && s.getBoundingClientRect().right <= innerWidth + 1);
  const svg = svgs[svgs.length - 1];
  if (!svg) return { found: false };
  const r = (/** @type {Element} */ el) => el.getBoundingClientRect();
  const labels = [...svg.querySelectorAll('.bc-dive-profile--time-label')];
  const entry = svg.querySelector('.bc-dive-profile--entry');
  const exit = svg.querySelector('.bc-dive-profile--exit');
  if (!labels.length || !entry || !exit) return { found: false };
  const zero = labels[0];
  const last = labels[labels.length - 1];
  const row = { top: Math.min(r(entry).top, r(exit).top), bottom: Math.max(r(entry).bottom, r(exit).bottom), left: r(entry).left, right: r(exit).right };
  const card = svg.closest('.bc-dive-profile') ?? svg.parentElement;
  const near = [...card.querySelectorAll('.bc-dive-profile--temperature-label, .bc-dive-profile--ppo2-label, button, [role="group"]')].filter((e) => e.getClientRects().length);
  const overlaps = near.filter((e) => {
    const b = r(e);
    return b.left < row.right && b.right > row.left && b.top < row.bottom && b.bottom > row.top;
  });
  const dLeft = r(entry).left - r(zero).left;
  // The axis line: the horizontal line that starts at the « 0 » tick and goes furthest.
  const zeroX = Number(zero.getAttribute('x'));
  const lastX = Number(last.getAttribute('x'));
  const axisEnd = Math.max(...[...svg.querySelectorAll('line.bc-dive-profile--axis')].filter((l) => l.getAttribute('y1') === l.getAttribute('y2') && Number(l.getAttribute('x1')) === zeroX).map((l) => Number(l.getAttribute('x2'))));
  const lastMinutes = Number((last.textContent ?? '').match(/\d+/)?.[0]);
  const values = labels.map((l) => Number((l.textContent ?? '').match(/\d+/)?.[0]));
  const d = svg.querySelector('.bc-dive-profile--trace')?.getAttribute('d') ?? '';
  const points = [...d.matchAll(/[ML]([\d.]+),/g)];
  const curveEnd = points.length ? Number(points[points.length - 1][1]) : NaN;
  // The real end of the dive: `minutes` when given (a stretched dive), else the last sample's time read back from the scale.
  const expectedEnd = minutes ? zeroX + (minutes / lastMinutes) * (lastX - zeroX) : curveEnd;
  const steps = values.slice(1).map((v, i) => v - values[i]);
  const gaps = labels.slice(1).map((l, i) => r(l).left - r(labels[i]).right);
  // The exit's place on the screen: the axis's end, scaled from the drawing (the desktop draws its chart at the mock-up's scale,
  // task 2026-12-10-571, 16 December 2026) to the screen.
  const box = /** @type {SVGSVGElement} */ (svg).viewBox?.baseVal;
  const scale = box && box.width ? r(svg).width / box.width : 1;
  const exitX = r(svg).left + axisEnd * scale;
  const dRight = r(exit).right - Math.max(r(last).right, exitX);
  return {
    found: true,
    zero: zero.textContent,
    entry: /^\S+ \d/.test(entry.textContent ?? ''),
    exit: /^\S+ \d/.test(exit.textContent ?? ''),
    left: Math.abs(dLeft) <= 0.5,
    right: Math.abs(dRight) <= 0.5,
    under: Math.abs(Number(entry.getAttribute('y')) - Number(zero.getAttribute('y')) - 15) < 0.01,
    inside: row.bottom <= r(svg).bottom + 0.5,
    apart: r(exit).left - r(entry).right >= 4,
    overlaps: overlaps.length,
    axisEndsAtExit: Math.abs(axisEnd - curveEnd) <= 0.5,
    curveEnds: Math.abs(curveEnd - expectedEnd) <= 0.5,
    lastBeforeEnd: !minutes || (lastMinutes <= minutes && minutes - lastMinutes < 2 * (steps[steps.length - 1] || minutes + 1)),
    labelInside: r(last).right <= r(svg).right + 0.5,
    evenSteps: steps.every((v) => v === steps[0]),
    apartLabels: gaps.every((g) => g >= 10),
    allUnits: labels.every((l) => /\smin$/.test(l.textContent ?? '')),
    step: steps[0],
    last: (last.textContent ?? '').replace(/\u00A0/g, ' '),
    dLeft: +dLeft.toFixed(2),
    dRight: +dRight.toFixed(2),
  };
}

/** In the page: mounts DiveProfile alone, `width` wide, with the first sample dive stretched to `minutes`. */
async function mountStretched(minutes, width, imperial, hover) {
  // The development server's dependency cache is its own folder (navigation.mjs), not node_modules/.vite.
  const svelteUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/svelte\.js(\?|$)/.test(n));
  if (!svelteUrl) return 0;
  const { mount, unmount } = await import(svelteUrl);
  const DiveProfile = (await import('/src/components/DiveProfile.svelte')).default;
  const { logbook } = await import('/src/lib/logbook.svelte.js');
  const { loadDive } = await import('/src/lib/dive-preload.js');
  const dive = await loadDive(logbook.dives[0].id);
  const ts = dive.samples.timeSeconds;
  const k = (minutes * 60) / ts[ts.length - 1];
  const samples = { ...dive.samples, timeSeconds: Array.from(ts, (v) => Math.round(v * k)) };
  const old = /** @type {any} */ (document.querySelector('#bc-profile-times'));
  old?.bcUnmount?.();
  old?.remove();
  const host = /** @type {any} */ (document.createElement('div'));
  host.id = 'bc-profile-times';
  host.style.cssText = `position:fixed;left:0;top:0;width:${Math.min(width, innerWidth)}px;background:#fff;z-index:99999`;
  document.body.appendChild(host);
  const prefs = imperial ? { ...logbook.prefs, length: 'ft', temperature: 'F', pressure: 'psi', volume: 'cuft', weight: 'lbs' } : logbook.prefs;
  const app = mount(DiveProfile, { target: host, props: { samples, cylinders: dive.cylinders, divemode: dive.divemode, maxDepthMm: dive.maxDepthMm, durationSeconds: minutes * 60, startIso: dive.date, meanDepthMm: dive.meanDepthMm, prefs, hover: !!hover } });
  host.bcUnmount = () => unmount(app);
  return 1;
}

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function profileTimesFlows(h) {
  const { openTab, closeOtherTabs, sleep, expect, shot } = h;
  const want = { found: true, entry: true, exit: true, left: true, right: true, under: true, inside: true, apart: true, overlaps: 0, axisEndsAtExit: true, curveEnds: true, lastBeforeEnd: true, labelInside: true, evenSteps: true, apartLabels: true };
  const visible = (tab) => tab.run(() => [...document.querySelectorAll('.bc-dive-profile--frame svg')].some((s) => s.getClientRects().length)).catch(() => false);

  for (const [label, width, height, mobile, desktop, theme, others] of /** @type {const} */ ([
    ['phone', 390, 844, true, false, 'md', [360, 412]],
    ['iPhone', 390, 844, true, false, 'ios', []],
    ['tablet', 1280, 800, false, false, 'md', [1024]],
    ['desktop', 1400, 900, false, true, 'md', [1100, 1800]],
  ])) {
    console.log(`${label}, ${width}x${height}: « Entrée » and « Sortie » under the time axis`);
    const tab = await openTab(width, height, mobile, false, desktop, { theme });
    await closeOtherTabs?.(tab.targetId);
    await sleep(1500);
    // The sample logbook is read (a cold development server can take several seconds).
    for (let i = 0; i < 100; i++) {
      const n = await tab.run(async () => (await import('/src/lib/logbook.svelte.js')).logbook.dives.length).catch(() => 0);
      if (n > 0) break;
      await sleep(200);
    }
    if (desktop) {
      await tab.run(() => (document.querySelector('.bc-desktop-logbook--row')?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })), 1));
    } else {
      for (let i = 0; i < 3; i++) {
        const ok = await tab.run(async () => {
          const { logbook } = await import('/src/lib/logbook.svelte.js');
          (await import('/src/lib/navigation.svelte.js')).openOver(`/dives/${logbook.dives[logbook.dives.length - 1].id}`);
          return 1;
        }).catch(() => 0);
        if (ok) break;
        await sleep(2000);
      }
    }
    for (let i = 0; i < 60 && !(await visible(tab)); i++) await sleep(150);
    await sleep(1200);
    // Every device, the desktop too since task 2026-12-10-571: the unit on the last label only.
    const deskLabels = (/** @type {number} */ _w) => ({ allUnits: false });
    expect(`${label} ${width}: the row lines up with the time labels, the axis ends at the exit`, { ...want, ...deskLabels(width) }, await tab.run(measureRow));
    if (process.env.BC_SHOTS) await shot(tab, `profile-times-${label}-${width}`);
    for (const other of others) {
      await tab.send('Emulation.setDeviceMetricsOverride', { width: other, height, deviceScaleFactor: 2, mobile });
      await sleep(1200);
      expect(`${label} ${other}: the row lines up with the time labels, the axis ends at the exit`, { ...want, ...deskLabels(other) }, await tab.run(measureRow));
    }
    if (label === 'phone' || label === 'desktop') {
      await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile });
      await sleep(800);
      // Each case: the dive's length, the units, the box's width, and the axis expected (a 78-minute dive: « 60 min » last;
      // every 20 min, 10 or 5 for short dives, the desktop as the tablet since task 2026-12-10-571).
      /** @type {[number, boolean, number, Record<string, unknown>][]} */
      const cases = desktop
        ? [[8, false, 320, { last: '5 min', step: 5 }], [12, false, 540, { last: '10 min', step: 5 }], [25, true, 540, { last: '20 min', step: 10 }], [78, false, 900, { last: '60 min', step: 20 }], [78, true, 540, { last: '60 min', step: 20 }], [190, false, 540, {}], [300, false, 900, {}]]
        : [[8, false, 320, { last: '5 min', step: 5 }], [12, false, 362, { last: '10 min', step: 5 }], [25, true, 362, { last: '20 min', step: 10 }], [78, false, 362, { last: '60 min', step: 20 }], [78, true, 390, { last: '60 min', step: 20 }], [190, false, 362, {}], [300, false, 320, {}]];
      for (const [minutes, imperial, box, axis] of cases) {
        const mounted = await tab.run(mountStretched, minutes, box, imperial, desktop).catch(() => 0);
        if (mounted !== 1) console.log('  (the profile could not be mounted alone)');
        await sleep(700);
        expect(
          `${label}: a ${minutes}-minute dive${imperial ? ' in imperial units' : ''}, ${Math.min(box, width)} px wide: the row lines up, the axis and the curve end at the exit`,
          { ...want, allUnits: false, ...axis },
          await tab.run(measureRow, '#bc-profile-times .bc-dive-profile--frame svg', minutes),
        );
      }
      await tab.run(() => {
        const host = /** @type {any} */ (document.querySelector('#bc-profile-times'));
        host?.bcUnmount?.();
        host?.remove();
        return 1;
      });
    }
    tab.ws.close();
  }
}
