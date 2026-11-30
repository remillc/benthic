// SPDX-License-Identifier: GPL-2.0
// The row of entry and exit times under the dive profile (task 2026-11-30-456), run by tests/e2e/navigation.mjs
// (`--profile-times-only`): « Entrée hh:mm » starts at the left edge of the time axis's « 0 » label and « Sortie hh:mm »
// ends at the right edge of its last label, within 0.5 px, 15 px under the axis labels, inside the chart and clear of the
// labels and buttons around it; on a phone, a tablet and the desktop at several widths, and for short (5- and 10-minute
// ticks) and long dives and imperial units (the profile mounted alone with a sample dive stretched to that length).
// With BC_SHOTS=<folder>: a screenshot of each device.

/** In the page: the row and the axis labels of the last visible profile (or of the one under `scope`). */
function measureRow(scope) {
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
  const dRight = r(exit).right - r(last).right;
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
    dLeft: +dLeft.toFixed(2),
    dRight: +dRight.toFixed(2),
  };
}

/** In the page: mounts DiveProfile alone, `width` wide, with the first sample dive stretched to `minutes`. */
async function mountStretched(minutes, width, imperial) {
  const svelteUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/\.vite\/deps\/svelte\.js/.test(n));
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
  const app = mount(DiveProfile, { target: host, props: { samples, cylinders: dive.cylinders, divemode: dive.divemode, maxDepthMm: dive.maxDepthMm, durationSeconds: minutes * 60, startIso: dive.date, meanDepthMm: dive.meanDepthMm, prefs } });
  host.bcUnmount = () => unmount(app);
  return 1;
}

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function profileTimesFlows(h) {
  const { openTab, closeOtherTabs, sleep, expect, shot } = h;
  const want = { found: true, entry: true, exit: true, left: true, right: true, under: true, inside: true, apart: true, overlaps: 0 };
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
    expect(`${label} ${width}: the row lines up with the time labels`, want, await tab.run(measureRow));
    if (process.env.BC_SHOTS) await shot(tab, `profile-times-${label}-${width}`);
    for (const other of others) {
      await tab.send('Emulation.setDeviceMetricsOverride', { width: other, height, deviceScaleFactor: 2, mobile });
      await sleep(1200);
      expect(`${label} ${other}: the row lines up with the time labels`, want, await tab.run(measureRow));
    }
    if (label === 'phone' || label === 'desktop') {
      await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile });
      await sleep(800);
      for (const [minutes, imperial, box] of /** @type {const} */ ([[8, false, 320], [12, false, 362], [12, true, 540], [190, false, 362], [78, true, 900]])) {
        await tab.run(mountStretched, minutes, box, imperial);
        await sleep(700);
        expect(`${label}: a ${minutes}-minute dive${imperial ? ' in imperial units' : ''}, ${Math.min(box, width)} px wide, keeps the alignment`, want, await tab.run(measureRow, '#bc-profile-times .bc-dive-profile--frame svg'));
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
