// SPDX-License-Identifier: GPL-2.0
// Press audit, Android look (to-do #342): every element a finger can press shows Material 3's pressed state when it is
// touched (docs/system-design.md, section 5, « Pressed state »). The app runs as tests/e2e/navigation.mjs runs it (imported
// for its harness), in Framework7's `md` theme, at 390x844 (phone) and 1280x800 (tablet). On each screen listed below it
// finds the visible elements that act (the outermost element with the hand pointer, as desktop/scripts/hover-audit.mjs does,
// plus the buttons, links and pressable roles), puts a finger on each (a touch that starts and is cancelled: nothing is
// clicked), and compares a capture of the element before and during the touch. An element whose pixels do not change has no
// pressed state. The kind of feedback met is listed too (Framework7's ripple, the list rows' ripple, a state layer).
//
//   node tests/e2e/press-audit.mjs [--phone-only|--tablet-only] [--verbose] [--shots <folder>]
//
// --shots writes, for each screen, a capture with the first pressed element of each kind (for a look by eye).
// Exit code 1 when an element shows nothing under the finger, 2 when Chrome or the core's host is missing.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const verbose = argv.includes('--verbose');
// --baseline: Framework7's own list of ripple elements, without the app's additions (lib/ripple-fix.js), to see what they change.
const baseline = argv.includes('--baseline');
const shotsAt = argv.indexOf('--shots');
const shots = shotsAt >= 0 ? argv[shotsAt + 1] : '';
if (shots) mkdirSync(shots, { recursive: true });

const harness = await import('./navigation.mjs');
const { openTab, sleep, cleanup } = harness;

/** The screens: a route in its section's view, then what to open over it (a sheet, a menu). */
const SCREENS = [
  { name: 'logbook', view: 'view-logbook', url: '/' },
  { name: 'logbook-fab', view: 'view-logbook', url: '/', open: '.page-current .fab > a, .page-current .bc-fab-menu--fab, .page-current .fab-right-bottom a' },
  { name: 'account-sheet', view: 'view-logbook', url: '/', open: '.page-current .bc-account-avatar, .bc-account-avatar' },
  { name: 'logbook-menu', view: 'view-logbook', url: '/', open: '.page-current .navbar .right a[aria-haspopup], .page-current .navbar .right .popover-open' },
  { name: 'dive', view: 'view-logbook', url: 'dive' },
  { name: 'dive-edit', view: 'view-logbook', url: 'dive-edit' },
  { name: 'filter', view: 'view-logbook', url: '/filter' },
  { name: 'sites', view: 'view-sites', url: '/sites/' },
  { name: 'statistics', view: 'view-statistics', url: '/statistics/' },
  { name: 'tools', view: 'view-tools', url: '/tools/' },
  { name: 'tools-ead', view: 'view-tools', url: '/tools/ead-mod' },
  { name: 'tools-ead-menu', view: 'view-tools', url: '/tools/ead-mod', open: '.page-current [aria-haspopup=listbox]' },
  { name: 'tools-best-mix', view: 'view-tools', url: '/tools/best-mix' },
  { name: 'tools-blender', view: 'view-tools', url: '/tools/blender' },
  { name: 'tools-desaturation', view: 'view-tools', url: '/tools/desaturation' },
  { name: 'plans', view: 'view-tools', url: '/plans/' },
  { name: 'settings', view: 'view-account', url: '/settings/' },
  { name: 'settings-units', view: 'view-account', url: '/settings/units' },
  { name: 'settings-display', view: 'view-account', url: '/settings/display' },
  { name: 'settings-cylinders', view: 'view-account', url: '/settings/cylinders/' },
  { name: 'account', view: 'view-account', url: '/account' },
  { name: 'about', view: 'view-account', url: '/about' },
];

/** In the page: marks the elements to press and returns them. */
function findCandidates() {
  document.querySelectorAll('[data-bc-press]').forEach((e) => e.removeAttribute('data-bc-press'));
  const ACT = 'button, a[href], [role=button], [role=tab], [role=option], [role=menuitem], [role=menuitemradio], [role=checkbox], [role=radio], [role=switch], label.item-content, .item-link';
  // The hand pointer says nothing on a touch screen (Framework7 gives it to the whole document on Android): an element
  // acts when it is a control, or when it has a click handler (Svelte 5 keeps a delegated one as the element's __click).
  const acts = (el) => el.matches(ACT) || !!el.__click || !!el.__pointerdown || typeof el.onclick === 'function';
  const path = (el) => {
    const parts = [];
    for (let n = el; n && n.nodeType === 1 && parts.length < 3; n = n.parentElement) {
      const cls = [...n.classList].filter((c) => c.startsWith('bc-') || ['link', 'button', 'item-link', 'tab-link', 'fab'].includes(c)).slice(0, 2).join('.');
      parts.unshift(n.tagName.toLowerCase() + (cls ? '.' + cls : n.getAttribute('role') ? `[role=${n.getAttribute('role')}]` : ''));
    }
    return parts.join(' > ');
  };
  // What is on top: an open sheet, popover, dialog or menu takes the touches; else the current pages.
  const overlays = [...document.querySelectorAll('.modal-in, .bc-fab-menu--open, .bc-row-menu, .bc-select-field--menu, [role=dialog]')].filter((o) => o.getClientRects().length);
  const roots = overlays.length ? overlays : [...document.querySelectorAll('.view.tab-active .page-current, .view.tab-active .page-master, .bc-bottom-nav, .bc-nav-rail, .toolbar.tabbar')];
  const out = [];
  let n = 0;
  for (const rootEl of roots) {
    for (const el of rootEl.querySelectorAll('*')) {
      if (!acts(el)) continue;
      if (el.closest('[aria-disabled=true], .disabled, :disabled, .bc-press-audit-skip')) continue;
      if (el.matches('input, textarea, select, [contenteditable]')) continue;
      // Scrims close what is over them: they have no pressed state.
      if ([...el.classList].some((c) => /scrim|backdrop/.test(c)) || el.getAttribute('role') === 'presentation') continue;
      const cs = getComputedStyle(el);
      if (cs.visibility !== 'visible' || cs.pointerEvents === 'none' || +cs.opacity === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
      const x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 2);
      const y = Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 2);
      const hit = document.elementFromPoint(x, y);
      if (!hit || !(el === hit || el.contains(hit))) continue;
      el.setAttribute('data-bc-press', String(n));
      out.push({ n: n++, path: path(el), text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40), x, y, box: { x: Math.max(0, r.left - 2), y: Math.max(0, r.top - 2), width: Math.min(r.width + 4, innerWidth), height: Math.min(r.height + 4, innerHeight) } });
    }
  }
  return out;
}

/** In the page, while the finger rests: which feedback the pressed element shows. */
function feedbackOf(n) {
  const el = document.querySelector(`[data-bc-press="${n}"]`);
  if (!el) return 'gone';
  const kinds = [];
  const scope = el.closest('.bc-list-ripple-host') ?? el;
  if (el.querySelector('.ripple-wave') || el.closest('*:has(> .ripple-wave)')) kinds.push('ripple');
  if (scope.querySelector('.bc-list-ripple') && el.closest('.bc-list-row, .bc-list-trow')) kinds.push('list-ripple');
  if (el.matches('.active-state') || el.closest('.active-state') || el.querySelector('.active-state')) kinds.push('active-state');
  return kinds.join('+') || 'css';
}

let failures = 0;
const layouts = [
  { name: 'phone', width: 390, height: 844, mobile: true },
  { name: 'tablet', width: 1280, height: 800, mobile: false },
].filter((l) => !argv.includes(l.name === 'phone' ? '--tablet-only' : '--phone-only'));

try {
  for (const layout of layouts) {
    console.log(`\n${layout.name} ${layout.width}x${layout.height}, Material look`);
    const tab = await openTab(layout.width, layout.height, layout.mobile, false, false, { theme: 'md' });
    if (baseline) await tab.run(() => { const t = document.getElementById('view-logbook').f7View.app.params.touch; t.touchRippleElements = t.touchRippleElements.replace(/, \[role='option'\].*$/, ''); });
    const dives = await tab.run(() => [...document.querySelectorAll('a[href^="/dives/"]')].map((a) => a.getAttribute('href')).filter((h) => /^\/dives\/\d+$/.test(h)));
    const firstDive = dives[0] ?? '/dives/1';
    for (const screen of SCREENS) {
      const url = screen.url === 'dive' ? firstDive : screen.url === 'dive-edit' ? `${firstDive}/edit` : screen.url;
      // Each screen from a fresh start of its view: Back to its first page, the section shown, then the route.
      await tab.run(() => {
        const app = document.getElementById('view-logbook')?.f7View?.app;
        for (const kind of ['sheet', 'popover', 'popup', 'actions', 'dialog']) app?.[kind]?.close?.(undefined, false);
      });
      await sleep(300);
      if (await tab.run(() => !!document.querySelector('.bc-fab-menu--open'))) await tab.run(() => window.dispatchEvent(new Event('bc:back')));
      await sleep(400);
      const moved = await tab.run((viewId, url) => {
        const view = document.getElementById(viewId)?.f7View;
        if (!view) return false;
        view.app.tab.show(`#${viewId}`);
        const router = view.router;
        if (router.currentRoute.url !== url) router.navigate(url, { animate: false, reloadAll: url === '/' || /\/$/.test(url) && url.split('/').length === 3 });
        return true;
      }, screen.view, url);
      if (!moved) {
        console.log(`  ${screen.name}: no view ${screen.view} here, skipped`);
        continue;
      }
      await sleep(1500);
      if (screen.open) {
        const opened = await tab.run((sel) => {
          const el = document.querySelector(sel);
          if (!el) return false;
          el.click();
          return true;
        }, screen.open);
        if (!opened) {
          console.log(`  ${screen.name}: nothing to open (${screen.open}), skipped`);
          continue;
        }
        await sleep(900);
      }
      // The screen from top to bottom: its scroller moved by most of its height each time (six times at most).
      const missing = [];
      const kinds = new Map();
      const seen = new Map();
      let shot = false;
      let total = 0;
      for (let step = 0; step < 6; step++) {
        if (step > 0) {
          const scrolled = await tab.run(() => {
            const roots = [...document.querySelectorAll('.modal-in, .bc-fab-menu--open')].filter((o) => o.getClientRects().length);
            const scope = roots.at(-1) ?? document.querySelector('.view.tab-active .page-current');
            const scrollers = scope ? [scope, ...scope.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) : [];
            const el = scrollers.sort((a, b) => b.clientHeight - a.clientHeight)[0];
            if (!el || el.scrollTop + el.clientHeight >= el.scrollHeight - 2) return false;
            el.scrollTop += Math.round(el.clientHeight * 0.8);
            return true;
          });
          if (!scrolled) break;
          await sleep(500);
        }
        const found = await tab.run(findCandidates);
        for (const item of found) {
          // Many rows of one list are one kind of element: three of a kind are enough once they all showed their state.
          // A fixed element (a bar, a button over the page) comes back at each scroll: it is pressed once.
          const key = item.path;
          if ((seen.get(key) ?? 0) >= 3 || seen.has(`${key}|${item.text}`)) continue;
          seen.set(`${key}|${item.text}`, 1);
          total++;
          const before = await tab.send('Page.captureScreenshot', { format: 'png', clip: { ...item.box, scale: 1 } }).catch(() => null);
          if (!before) continue;
          await tab.touch('touchStart', item.x, item.y);
          await sleep(300);
          const during = await tab.send('Page.captureScreenshot', { format: 'png', clip: { ...item.box, scale: 1 } });
          const kind = await tab.run(feedbackOf, item.n).catch(() => 'gone');
          if (shots && !shot && kind !== 'gone') {
            const full = await tab.send('Page.captureScreenshot', { format: 'png' });
            writeFileSync(path.join(shots, `${layout.name}-${screen.name}.png`), Buffer.from(full.data, 'base64'));
            shot = true;
          }
          await tab.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
          await sleep(400);
          const changed = before.data !== during.data;
          kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
          if (!changed) missing.push({ ...item, kind });
          else {
            seen.set(key, (seen.get(key) ?? 0) + 1);
            if (verbose) console.log(`    ok  ${kind.padEnd(18)} ${item.path} "${item.text}"`);
          }
        }
      }
      const summary = [...kinds].map(([k, c]) => `${k} ${c}`).join(', ');
      console.log(`  ${screen.name}: ${total} pressed, ${missing.length} without a pressed state (${summary})`);
      for (const m of missing) console.log(`    NO PRESS  ${m.path}  "${m.text}"  [${m.kind}]`);
      failures += missing.length;
    }
    await tab.close?.();
  }
} finally {
  cleanup();
}
console.log(failures ? `\n${failures} elements without a pressed state` : '\nevery pressed element shows its pressed state');
process.exit(failures ? 1 : 0);
