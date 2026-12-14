// SPDX-License-Identifier: GPL-2.0
// The Mac's main window has no title bar (task 2026-12-14-594): the system draws its three buttons over the top left of the
// app. On every screen and state, in a large window, the smallest one (768x560) and the smallest one with « Grande » text,
// nothing the diver reads or clicks lies under them, and everything clickable at the top of the window is taken out of the
// strip that moves it. Windows keeps its title bar: no strip, no room.
//
//   node tests/e2e/macos-window.mjs          (the same setting up as tests/visual/compare.mjs: Chrome, BENTHIC_HOST, BC_E2E_PORT)
//
// With BC_SHOTS=<folder> a picture of each state is saved, the buttons drawn where the system draws them.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const { MAC_WINDOW } = createRequire(import.meta.url)('../../desktop/windows.cjs');
const { openTab, openPlusTab, sleep, cleanup } = await import('./navigation.mjs');
const shots = process.env.BC_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

/** Runs in the page: what lies under the window's buttons, and what is clickable in the strip but would move the window. */
function look(at) {
  // Three buttons of 14 x 16 px, 20 px apart; 2 px around them.
  const area = { left: at.x - 2, top: at.y - 2, right: at.x + 56, bottom: at.y + 18 };
  const name = (e) => `${e.tagName.toLowerCase()}${typeof e.className === 'string' && e.className ? `.${e.className.trim().split(/\s+/)[0]}` : ''}`;
  const under = new Set();
  const visible = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  for (let x = area.left; x <= area.right; x += 4) {
    for (let y = Math.max(0, area.top); y <= area.bottom; y += 4) {
      const e = document.elementFromPoint(x, y);
      const hit = e?.closest('button, a, input, textarea, [role=button], img, video, canvas, svg');
      if (hit && !hit.closest('[aria-hidden=true]')) under.add(name(hit));
    }
  }
  // Text on top at its own place.
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const parent = node.parentElement;
    if (!node.textContent.trim() || !parent || !visible(parent)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.width < 2 || r.right <= area.left || r.left >= area.right || r.bottom <= area.top || r.top >= area.bottom) continue;
      const top = document.elementFromPoint(Math.max(r.left + 1, area.left), Math.max(r.top + 1, area.top));
      if (top && (parent.contains(top) || top.contains(parent))) under.add(`« ${node.textContent.trim().slice(0, 30)} »`);
    }
  }
  const strip = document.querySelector('.bc-window-drag');
  const stripHeight = strip ? strip.getBoundingClientRect().height : 0;
  const lost = new Set();
  for (let x = 2; x < innerWidth; x += 6) {
    for (let y = 2; y < stripHeight; y += 6) {
      let e = document.elementFromPoint(x, y);
      for (let up = e; up && up !== document.body; up = up.parentElement) {
        if (getComputedStyle(up).webkitAppRegion === 'no-drag') { e = null; break; }
      }
      // What answers a click and is not in theme.css's list: a role, or a click handler (Svelte keeps it on the element).
      const hit = e?.closest('[role=button], [role=checkbox], [role=switch], [role=radio], [onclick]') ?? (e && (e.onclick || Object.getOwnPropertySymbols(e).some((k) => e[k]?.click)) ? e : null);
      if (hit && !/scrim|backdrop/.test(name(hit))) lost.add(name(hit));
    }
  }
  return {
    strip: stripHeight,
    first: document.body.firstElementChild === strip,
    under: [...under],
    lost: [...lost],
  };
}

function drawButtons(at) {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;left:${at.x + 1}px;top:${at.y + 2}px;z-index:2147483647;display:flex;gap:8px;pointer-events:none`;
  for (const c of ['#FF5F57', '#FEBC2E', '#28C840']) el.insertAdjacentHTML('beforeend', `<span style="width:12px;height:12px;border-radius:6px;background:${c}"></span>`);
  document.documentElement.append(el);
  return 1;
}

const over = (p) => `import('/src/lib/navigation.svelte.js').then((m) => { m.openOver('${p}'); return 1; })`;
const click = (selector) => `(document.querySelector(${JSON.stringify(selector)})?.click(), !!document.querySelector(${JSON.stringify(selector)}))`;
const nav = (change) => `import('/src/lib/navigation.svelte.js').then((m) => { ${change}; return 1; })`;
/** A component alone, mounted in the page (the full-screen viewers, without photos in the sample logbook). */
const mount = (file, props) => `Promise.all([import('/@id/svelte'), import('${file}')]).then(([s, c]) => { s.mount(c.default, { target: document.body, props: ${props} }); return 1; })`;
const PICTURE = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="gray"/></svg>';

/** @type {{ name: string, access?: any, query?: string, plain?: boolean, steps?: string[] }[]} */
const STATES = [
  { name: 'logbook' },
  { name: 'sites', steps: [click('.bc-nav-rail--item[href="#sites"]')] },
  { name: 'profile', steps: [click('.bc-nav-rail--item[href="#profile"]')] },
  { name: 'statistics', steps: [click('.bc-nav-rail--item[href="#statistics"]')] },
  { name: 'tools', steps: [click('.bc-nav-rail--item[href="#tools"]')] },
  { name: 'dive', steps: [click('.bc-desktop-logbook--row, .bc-list-row')] },
  { name: 'about', steps: [over('/about')] },
  { name: 'new-dive', steps: [over('/dives/new')] },
  { name: 'download', steps: [over('/download')] },
  { name: 'edit-dive', steps: [over('/dives/5/edit')] },
  { name: 'filter', steps: [over('/filter')] },
  { name: 'new-site', steps: [over('/sites/new')] },
  { name: 'new-statistic', steps: [click('.bc-nav-rail--item[href="#statistics"]'), over('/statistics/new')] },
  { name: 'import', steps: [over('/account/import')] },
  { name: 'account-sheet', steps: [click('.bc-account-avatar')] },
  { name: 'manage-account', steps: [nav('m.openManageAccount()')] },
  { name: 'backup', steps: [nav('m.openBackup()')] },
  { name: 'photo', steps: [mount('/src/components/DocumentFullScreen.svelte', `{ images: [{ url: ${JSON.stringify(PICTURE)}, label: 'x' }], title: 'Certificat', line: 'Recto', onclose() {} }`)] },
  { name: 'activation', plain: true, access: { noLogbook: true, signedIn: false } },
  { name: 'sign-in', plain: true, access: { noLogbook: true, signedIn: false }, steps: [click('.bc-desktop-activation--rows .bc-release-row')] },
  { name: 'first-logbook', plain: true, access: { noLogbook: true, signedIn: true, granted: true, daysAgo: 0, plan: 'bureau' } },
  { name: 'plan-sheet', plain: true, access: { noLogbook: true, signedIn: true, granted: true, daysAgo: 0, plan: 'bureau' }, steps: [click('.bc-desktop-activation--plan .bc-desktop-activation--link')] },
  { name: 'no-plan', plain: true, access: { noLogbook: true, signedIn: true, granted: false, daysAgo: 0, endedOn: '2026-11-03', store: 'apple', email: 'vous@exemple.com' } },
  { name: 'sample', plain: true, access: { noLogbook: true, signedIn: false }, query: 'sample=1' },
  { name: 'read-only', plain: true, access: { signedIn: true, granted: false, daysAgo: 3, endedOn: '2026-11-20', store: 'apple' } },
  { name: 'warning', plain: true, access: { signedIn: true, granted: true, daysAgo: 26, plan: 'plus' } },
  { name: 'closed', plain: true, access: { noLogbook: true, signedIn: true, granted: true, daysAgo: 0, plan: 'plus' }, steps: ["import('/src/lib/desktop-logbooks.svelte.js').then((m) => { m.logbooks.recent = [{ id: 'main', kind: 'main', name: 'Mon carnet', dives: 40, sites: 8, open: false }]; return 1; })"] },
];
// The window's size in the page's px: « Grande » text is a zoom, which makes the page smaller.
const SIZES = [['large', 1440, 900], ['small', 768, 560], ['small-zoomed', 668, 487]];

const only = process.env.BC_ONLY?.split(',');
let failures = 0;
let checks = 0;
const problems = [];
for (const state of STATES) {
  if (only && !only.includes(state.name)) continue;
  for (const [size, width, height] of SIZES) {
    const label = `${state.name} ${size}`;
    const open = state.plain ? openTab : openPlusTab;
    const tab = await open(width, height, false, false, true, { theme: 'md', scale: 1, platform: 'darwin', access: state.access, query: state.query });
    try {
      await sleep(1200);
      for (const step of state.steps ?? []) {
        const done = await tab.run(new Function(`return (async () => (${step}))()`));
        if (!done) console.log(`  ${label}: a step found nothing: ${step.slice(0, 90)}`);
        await sleep(1200);
      }
      const r = await tab.run(look, MAC_WINDOW.trafficLightPosition);
      checks++;
      const ok = r.strip === 28 && r.first && !r.under.length && !r.lost.length;
      if (!ok) {
        failures++;
        problems.push(label);
      }
      console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : ` ${JSON.stringify(r)}`}`);
      if (shots) {
        await tab.run(drawButtons, MAC_WINDOW.trafficLightPosition);
        const { data } = await tab.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(shots, `${state.name}-${size}.png`), Buffer.from(data, 'base64'));
      }
    } finally {
      await tab.send('Page.close').catch(() => {});
      tab.ws.close();
    }
  }
}
// Windows: the system's title bar, nothing changes in the app.
if (!only) {
  const tab = await openTab(1440, 900, false, false, true, { theme: 'md', scale: 1, platform: 'win32' });
  const r = await tab.run(() => ({ strip: !!document.querySelector('.bc-window-drag'), room: getComputedStyle(document.documentElement).getPropertyValue('--bc-window-buttons-width').trim() }));
  checks++;
  const ok = !r.strip && r.room === '0px';
  if (!ok) (failures++, problems.push('windows'));
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} Windows: no strip, no room ${JSON.stringify(r)}`);
  tab.ws.close();
}
console.log(`\n${checks - failures} of ${checks} passed${problems.length ? `; failed: ${problems.join(', ')}` : ''}`);
cleanup();
setTimeout(() => process.exit(failures ? 1 : 0), 300);
