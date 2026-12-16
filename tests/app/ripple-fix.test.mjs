// The pressed state on Android (to-do #342; todo 92): Framework7's touch ripple on every pressable element, kept on it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL(`../../app/src/${p}`, import.meta.url), 'utf8');

function fakeEnv(position, extra = {}) {
  const style = {};
  class Fake {
    classList = { contains: () => false };
    style = style;
    getBoundingClientRect = () => ({ left: 0, top: 0, right: 40, bottom: 40, width: 40, height: 40 });
    querySelectorAll = () => extra.children ?? [];
  }
  globalThis.HTMLElement = Fake;
  globalThis.getComputedStyle = () => ({ position, isolation: 'auto', zIndex: 'auto', overflow: 'visible', ...extra.style });
  return new Fake();
}

test('a static button becomes the box of the wave: positioned, clipping, own stacking context', async () => {
  const { prepareRippleTarget } = await import('../../app/src/lib/ripple-fix.js');
  const el = fakeEnv('static');
  prepareRippleTarget(el);
  assert.deepEqual(el.style, { position: 'relative', overflow: 'hidden', isolation: 'isolate' });
});

// Changed for to-do #342: a positioned element with a background (« Centrer sur ma position » over the map) hid the wave,
// which Framework7 draws at z-index -1, behind that background. It now gets its own stacking context; it keeps its position.
test('a positioned element keeps its position and gets a stacking context, so the wave shows over its background', async () => {
  const { prepareRippleTarget } = await import('../../app/src/lib/ripple-fix.js');
  for (const position of ['absolute', 'relative', 'fixed', 'sticky']) {
    const el = fakeEnv(position);
    prepareRippleTarget(el);
    assert.deepEqual(el.style, { isolation: 'isolate', overflow: 'hidden' }, position);
  }
  prepareRippleTarget(null);
});

test('a positioned element whose content shows outside it (a badge) is not clipped; one with a z-index is left alone', async () => {
  const { prepareRippleTarget } = await import('../../app/src/lib/ripple-fix.js');
  const badge = { getBoundingClientRect: () => ({ left: 30, top: -6, right: 46, bottom: 10, width: 16, height: 16 }) };
  const el = fakeEnv('absolute', { children: [badge], style: { zIndex: '3' } });
  prepareRippleTarget(el);
  assert.deepEqual(el.style, {});
});

test("the app's pressable elements are added to Framework7's ripple list, once, after its own", async () => {
  const { extendRippleElements, PRESS_ELEMENTS, rippleTargetOf } = await import('../../app/src/lib/ripple-fix.js');
  const app = { params: { touch: { touchRippleElements: '.ripple, .link, button' } } };
  extendRippleElements(app);
  extendRippleElements(app);
  assert.equal(app.params.touch.touchRippleElements, `.ripple, .link, button, ${PRESS_ELEMENTS}`);
  for (const kind of ["[role='option']", "[role='menuitem']", "[role='tab']", "[role='button']", '.bc-tonal-button', '.bc-outlined-button', '.bc-text-button', '.bc-icon-button', '.bc-press']) {
    assert.ok(PRESS_ELEMENTS.split(', ').includes(kind), kind);
  }
  // The touch looks for the same element Framework7 ripples.
  let asked = '';
  const target = { closest: (s) => ((asked = s), 'found') };
  globalThis.Element = function () {};
  Object.setPrototypeOf(target, globalThis.Element.prototype);
  assert.equal(rippleTargetOf(target), 'found');
  assert.equal(asked, app.params.touch.touchRippleElements);
});

test('the fix is installed at start, before Framework7 handles touches; the list is extended once the app exists', () => {
  assert.match(read('start.js'), /installRippleFix\(\);/);
  assert.match(read('lib/ripple-fix.js'), /capture: true/);
  assert.match(read('App.svelte'), /extendRippleElements\(f7\);/);
});

test('the navigation bar and rail show the pressed layer on their pill, on Android only, without motion when asked', () => {
  assert.match(read('components/NavigationBar.svelte'), /class="bc-navigation-bar--pill bc-press-indicator"/);
  assert.equal(read('components/NavRail.svelte').match(/class="bc-nav-rail--icon bc-press-indicator"/g)?.length, 3);
  const css = read('theme.css');
  assert.match(css, /\.md :is\(:active, \.active-state\) > \.bc-press-indicator::before \{\s*opacity: 0\.1;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.md \.bc-press-indicator::before \{\s*transition: none;/);
  assert.doesNotMatch(css, /^\s*\.bc-press-indicator/m, 'never outside the md theme');
});

test('the rows and cards that are links carry bc-press (account sheet, settings, filter, tools, about, statistics)', () => {
  const sheet = read('components/AccountSheet.svelte');
  const android = sheet.slice(sheet.indexOf('href="#offer-sync"'));
  assert.equal((android.match(/<a [^>]*class="bc-account-sheet--row/g) ?? []).length, 0, 'every Android row of the sheet');
  assert.ok((android.match(/class="bc-press bc-account-sheet--row/g) ?? []).length >= 6);
  assert.match(read('pages/Settings.svelte'), /class="bc-press bc-settings--overview-row"/);
  assert.match(read('pages/Filter.svelte'), /class="bc-press bc-filter--row"/);
  const tools = read('pages/Tools.svelte');
  assert.doesNotMatch(tools, /class="bc-tools--(gas|card)"/);
  assert.match(read('pages/About.svelte'), /class="bc-press bc-about-card--row /);
  assert.match(read('pages/Statistics.svelte'), /class="bc-statistics--chart-card bc-statistics--chart-link bc-press"/);
  assert.match(read('components/HeatMapCard.svelte'), /class="bc-stats-heatmap bc-stats-heatmap--link bc-press"/);
});
