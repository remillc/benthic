// SPDX-License-Identifier: GPL-2.0
// Android tablets: one pane below 840 dp, and the dive page in one column (task 2026-12-01-472), run by
// tests/e2e/navigation.mjs (`--tablet-panes-only`).
//  - 600 x 960 and 960 x 600 (a small tablet), 800 x 1280 (a large tablet upright): the rail, the list alone with no dive
//    selected; a tap opens the dive alone with a back arrow; the arrow and the system Back return to the list where it was;
//  - 1280 x 800: the list and the dive side by side; turned upright, the open dive stays, alone; turned back, beside the list;
//  - on every width, the dive page is one column as wide as the pane (no width cap), the header map as wide as the pane, no tab or
//    chip cut, the profile graph as wide as its card; the other tabs keep the column;
//  - the phone (390 x 844) keeps its bottom bar and its page.
// With BC_SHOTS=<folder> each screen is also saved as a screenshot, for the side-by-side check with the mock-ups.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function tabletPanesFlows(h) {
  const { openTab, closeOtherTabs, sleep, expect, shot, settled, hardwareBack } = h;

  /** @param {any} tab */
  const prepare = async (tab) => {
    await closeOtherTabs?.(tab.targetId);
    await tab.send('Page.bringToFront');
    await tab.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  };
  /** Polls the page until `check` is true. @param {any} tab @param {(a?: any) => boolean} check */
  const waitFor = async (tab, check, arg) => {
    for (let i = 0; i < 100; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  /** The window turned: the same tab at another size. @param {any} tab */
  const resize = async (tab, width, height) => {
    await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
    await sleep(1200);
  };
  const snap = async (tab, name) => {
    if (process.env.BC_SHOTS) await shot(tab, `tablet-panes-${name}`);
  };

  /** What the Carnet view shows. */
  const panes = () => {
    const view = document.querySelector('#view-logbook');
    const router = view?.f7View?.router;
    const dive = [...document.querySelectorAll('#view-logbook > .page.bc-dive-detail')].find((p) => /page-current/.test(p.className));
    const list = document.querySelector('#view-logbook > .page-master');
    const box = (el) => el?.getBoundingClientRect();
    const visible = (el) => {
      const r = box(el);
      return !!r && r.width > 0 && r.right > 0 && r.left < innerWidth && getComputedStyle(el).visibility !== 'hidden';
    };
    const back = dive?.querySelector('.navbar .left a.back, .navbar .left .link');
    const more = dive?.querySelector('.navbar .right a');
    const rail = document.querySelector('.bc-nav-rail');
    return {
      two: !!view?.classList.contains('view-master-detail'),
      route: (router?.currentRoute?.url ?? '').replace(/\?.*$/, ''),
      rail: visible(rail),
      bottomBar: document.documentElement.classList.contains('bc-bottom-nav'),
      // On top at the middle of its box: the list behind a dive opened over it is not shown.
      listShown: visible(list) && (() => {
        const r = box(list);
        return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.page-master');
      })(),
      diveShown: !!dive && visible(dive),
      selected: document.querySelectorAll('#view-logbook .bc-dive-row--selected, #view-logbook .bc-list-row--selected, #view-logbook .bc-dive-row--card-selected').length > 0,
      backShown: !!back && visible(back) && getComputedStyle(back).display !== 'none' && box(back).left < box(dive).left + 80,
      moreRight: !!more && visible(more) && box(more).right > box(dive).right - 80,
      diveLeft: Math.round(box(dive)?.left ?? -1),
      diveWidth: Math.round(box(dive)?.width ?? -1),
      railRight: Math.round(box(rail)?.right ?? -1),
      listWidth: Math.round(box(list)?.width ?? -1),
      listScroll: Math.round(list?.querySelector('.page-content')?.scrollTop ?? -1),
    };
  };
  /** The dive page's layout: the column, the header map, the tabs, the chips, the profile. */
  const column = () => {
    const page = [...document.querySelectorAll('#view-logbook > .page.bc-dive-detail')].find((p) => /page-current/.test(p.className));
    if (!page) return { page: false };
    const pr = page.getBoundingClientRect();
    const body = page.querySelector('.bc-dive-detail--body');
    const br = body?.getBoundingClientRect();
    const hero = page.querySelector('.bc-dive-detail--hero')?.getBoundingClientRect();
    const tabs = page.querySelector('.bc-dive-detail--tabs');
    const tabsCut = !tabs || tabs.scrollWidth > tabs.clientWidth + 1 || [...tabs.querySelectorAll('[role="tab"]')].some((t) => t.getBoundingClientRect().right > tabs.getBoundingClientRect().right + 1);
    const card = page.querySelector('.bc-dive-profile');
    const cr = card?.getBoundingClientRect();
    const chips = [...(card?.querySelectorAll('.bc-dive-profile--chip') ?? [])];
    const chipsCut = !chips.length || chips.some((c) => {
      const r = c.getBoundingClientRect();
      return r.right > cr.right + 1 || r.width < 20;
    });
    const tops = new Set(chips.map((c) => Math.round(c.getBoundingClientRect().top)));
    const temperature = chips.map((c) => c.querySelector('.bc-dive-profile--face-shown')?.textContent?.trim() ?? '').find((x) => /^Temp/.test(x)) ?? '';
    const chipBox = chips[0]?.getBoundingClientRect();
    const svg = card?.querySelector('.bc-dive-profile--frame svg');
    const sr = svg?.getBoundingClientRect();
    const fields = page.querySelector('.bc-desktop-dive-fields');
    return {
      page: true,
      oneColumn: page.classList.contains('bc-dive-detail--one-column'),
      width: Math.round(br?.width ?? -1),
      centred: !!br && Math.abs(br.left - pr.left - (pr.right - br.right)) <= 2,
      // Christian's decision of 1 December 2026: the column is as wide as the pane (no 680 dp cap).
      fillsPane: !!br && Math.abs(br.width - pr.width) <= 1,
      heroFull: !!hero && Math.abs(hero.width - pr.width) <= 1,
      tabsCut,
      chipsCut,
      chipsOneRow: tops.size === 1,
      temperature,
      chipHeight: Math.round(chipBox?.height ?? 0),
      chipRadius: chips[0] ? getComputedStyle(chips[0]).borderTopLeftRadius : '',
      graphFills: !!sr && !!cr && sr.width >= cr.width - 40,
      graphHeight: Math.round(sr?.height ?? 0),
      twoColumns: !!fields?.classList.contains('bc-desktop-dive-fields--cols') || !!page.querySelector('.bc-desktop-dive-fields--info-columns'),
      fieldsInside: !!fields && !!br && fields.getBoundingClientRect().left >= br.left - 1 && fields.getBoundingClientRect().right <= br.right + 1,
    };
  };
  const openFirstDive = async (tab) => {
    const box = await tab.run(() => {
      const a = [...document.querySelectorAll('#view-logbook > .page-master a[href^="/dives/"]')].find((x) => x.getBoundingClientRect().height > 0 && x.getBoundingClientRect().top > 60);
      const r = a?.getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + Math.min(r.height / 2, 30), href: a.getAttribute('href') } : null;
    });
    if (!box) throw new Error('no dive row');
    await tab.tapAt(box.x, box.y);
    await waitFor(tab, () => !!document.querySelector('#view-logbook > .page-current.bc-dive-detail .bc-dive-detail--body'));
    await sleep(900);
    return box.href.replace(/\?.*$/, '');
  };
  /** Checks the column on each tab of the dive page. */
  const checkTabs = async (tab, name) => {
    for (const key of ['info', 'equipment', 'gas', 'notes', 'map']) {
      await tab.run((k) => (document.querySelector(`#view-logbook > .page-current.bc-dive-detail [role="tab"][data-tab="${k}"]`)?.click(), 1), key);
      await sleep(500);
      const c = await tab.run(column);
      expect(`${name}, tab ${key}: one column as wide as the pane, the fields inside it, no tab cut`, { oneColumn: true, centred: true, fillsPane: true, twoColumns: false, fieldsInside: true, tabsCut: false }, c);
      if (key !== 'info') await snap(tab, `${name.replace(/\W+/g, '-')}-${key}`);
    }
    await tab.run(() => (document.querySelector('#view-logbook > .page-current.bc-dive-detail [role="tab"][data-tab="info"]')?.click(), 1));
    await sleep(300);
  };

  // ================================================================================================================
  for (const [name, width, height] of [
    ['small tablet portrait', 600, 960],
    ['small tablet landscape', 960, 600],
    ['large tablet portrait', 800, 1280],
  ]) {
    console.log(`Android ${name}, ${width}x${height}: one pane at a time`);
    const tab = await openTab(width, height, true, false, false, { theme: 'md' });
    await prepare(tab);
    await waitFor(tab, () => !!document.querySelector('#view-logbook > .page-master a[href^="/dives/"]'));
    await sleep(800);
    let s = await tab.run(panes);
    expect(`${name}: the rail, the list alone, no dive selected`, { rail: true, bottomBar: false, two: false, listShown: true, diveShown: false, selected: false, route: '/' }, s);
    await snap(tab, `${name.replace(/\W+/g, '-')}-list`);
    // The list scrolled a little, to see that Back returns to it where it was.
    await tab.run(() => (document.querySelector('#view-logbook > .page-master .page-content')?.scrollTo({ top: 120 }), 1));
    await sleep(400);
    const scroll = (await tab.run(panes)).listScroll;
    const href = await openFirstDive(tab);
    await settled(tab, `${name}: the dive opens`, { route: href });
    s = await tab.run(panes);
    expect(`${name}: the dive alone in full width beside the rail, the back arrow top left, « ⋯ » top right`, { two: false, listShown: false, diveShown: true, rail: true, backShown: true, moreRight: true, diveLeft: s.railRight, diveWidth: width - s.railRight }, s);
    const c = await tab.run(column);
    expect(`${name}: one column as wide as the pane, the map as wide as the pane, no tab or chip cut, the graph as wide as its card`, { oneColumn: true, centred: true, fillsPane: true, heroFull: true, tabsCut: false, chipsCut: false, graphFills: true, twoColumns: false }, c);
    // The mock-ups' compact outlined chips: one row, « Température » in full, 32 dp high, 8 dp corners.
    expect(`${name}: the five chips on one row, « Température » in full, 32 dp chips with 8 dp corners`, { chipsOneRow: true, temperature: 'Température', chipHeight: 32, chipRadius: '8px' }, c);
    await snap(tab, `${name.replace(/\W+/g, '-')}-dive`);
    await checkTabs(tab, name);
    // The back arrow.
    await tab.run(() => (/** @type {HTMLElement} */ (document.querySelector('#view-logbook > .page-current.bc-dive-detail .navbar .left a'))?.click(), 1));
    await sleep(900);
    await settled(tab, `${name}: the back arrow returns to the list`, { route: '/' });
    s = await tab.run(panes);
    expect(`${name}: the list again, where it was, no dive selected`, { listShown: true, diveShown: false, selected: false, listScroll: scroll }, s);
    // The system Back.
    await openFirstDive(tab);
    await hardwareBack(tab);
    await sleep(900);
    await settled(tab, `${name}: the system Back returns to the list`, { route: '/' });
    s = await tab.run(panes);
    expect(`${name}: the list again after Back, where it was`, { listShown: true, diveShown: false, listScroll: scroll }, s);
    tab.ws.close();
  }

  // ================================================================================================================
  console.log('Android large tablet, 1280x800: two panes in landscape, one upright, the open dive kept');
  const tab = await openTab(1280, 800, true, false, false, { theme: 'md' });
  await prepare(tab);
  await waitFor(tab, () => !!document.querySelector('#view-logbook > .page-master a[href^="/dives/"]'));
  await sleep(1200);
  const href = await openFirstDive(tab);
  let s = await tab.run(panes);
  expect('1280x800: the list and the dive side by side', { two: true, listShown: true, diveShown: true, route: href, selected: true }, s);
  // The list 30 % wider in landscape on a tablet (Christian, 15 December 2026, over the mock-ups' 360 dp): 468 dp, the dive 716.
  expect('1280x800: the list 468 dp wide, the dive the rest beside the rail', { listWidth: 468, diveLeft: s.railRight + 468, diveWidth: 1280 - s.railRight - 468 }, s);
  let c = await tab.run(column);
  expect('1280x800: the dive in one column as wide as the pane, the map as wide as the pane, nothing cut, the graph as wide as its card', { oneColumn: true, centred: true, fillsPane: true, heroFull: true, tabsCut: false, chipsCut: false, graphFills: true, twoColumns: false }, c);
  const height = c.graphHeight;
  await snap(tab, 'large-tablet-landscape-dive');
  await checkTabs(tab, '1280x800');
  await resize(tab, 800, 1280);
  s = await tab.run(panes);
  expect('turned upright: the same dive, alone, with the back arrow', { two: false, listShown: false, diveShown: true, route: href, backShown: true }, s);
  c = await tab.run(column);
  expect('turned upright: one centred column, the graph as wide as its card and as high as before', { oneColumn: true, centred: true, fillsPane: true, graphFills: true, graphHeight: height }, c);
  await snap(tab, 'large-tablet-turned-portrait-dive');
  await resize(tab, 1280, 800);
  s = await tab.run(panes);
  expect('turned back: the same dive beside the list', { two: true, listShown: true, diveShown: true, route: href }, s);
  await snap(tab, 'large-tablet-turned-back-landscape');

  // The on-screen keyboard (bug of 20 December 2026): editing a field of the dive opens it, and the native side shortens the
  // WebView by its height at the same width (SafeAreaInsets.java, lib/keyboard.js). The panes and the orientation stay.
  /** Edits the air temperature, the keyboard open over `kb` dp of the window's height. */
  const keyboardOpen = async (width, height, kb) => {
    await tab.run(() => (/** @type {HTMLElement} */ (document.querySelector('#view-logbook > .page-current.bc-dive-detail [data-field="airTemp"] .bc-desktop-edit-field--rest'))?.click(), 1));
    await waitFor(tab, () => !!document.querySelector('#view-logbook > .page-current.bc-dive-detail [data-field="airTemp"] input'));
    const focused = await tab.run(() => {
      const input = /** @type {HTMLInputElement} */ (document.querySelector('#view-logbook > .page-current.bc-dive-detail [data-field="airTemp"] input'));
      input?.focus();
      return document.activeElement === input;
    });
    expect(`${width}x${height}: the air temperature is being edited`, { focused: true }, { focused });
    await resize(tab, width, height - kb);
    await tab.run((k) => {
      document.documentElement.style.setProperty('--bc-keyboard-height', `${k}px`);
      document.documentElement.classList.add('bc-keyboard-open');
      return 1;
    }, kb);
    await sleep(600);
  };
  const keyboardClosed = async (width, height) => {
    await tab.run(() => {
      document.documentElement.style.setProperty('--bc-keyboard-height', '0px');
      document.documentElement.classList.remove('bc-keyboard-open');
      /** @type {HTMLElement|null} */ (document.activeElement)?.blur();
      return 1;
    });
    await resize(tab, width, height);
  };
  const shape = () => ({ portrait: document.documentElement.classList.contains('bc-portrait') });
  console.log('Android large tablet, 1280x800 and 800x1280: the keyboard keeps the panes');
  await keyboardOpen(1280, 800, 380);
  s = await tab.run(panes);
  expect('1280x800, keyboard open: the list and the dive still side by side, the list 468 dp wide', { two: true, listShown: true, diveShown: true, route: href, listWidth: 468 }, s);
  expect('1280x800, keyboard open: still landscape', { portrait: false }, await tab.run(shape));
  await snap(tab, 'large-tablet-landscape-keyboard');
  await keyboardClosed(1280, 800);
  s = await tab.run(panes);
  expect('1280x800, keyboard closed: the list and the dive side by side', { two: true, listShown: true, diveShown: true, route: href }, s);
  // Upright, the keyboard leaves a window wider than tall: it stays a portrait one.
  await resize(tab, 800, 1280);
  await keyboardOpen(800, 1280, 600);
  s = await tab.run(panes);
  expect('800x1280, keyboard open: the same dive, alone, with the back arrow', { two: false, listShown: false, diveShown: true, route: href, backShown: true }, s);
  expect('800x1280, keyboard open: still portrait', { portrait: true }, await tab.run(shape));
  await keyboardClosed(800, 1280);
  // Turned with the keyboard open: the new width is taken.
  await keyboardOpen(800, 1280, 600);
  await resize(tab, 1280, 800 - 380);
  s = await tab.run(panes);
  expect('turned to landscape with the keyboard open: landscape', { portrait: false }, await tab.run(shape));
  await keyboardClosed(1280, 800);
  s = await tab.run(panes);
  expect('turned back to landscape, keyboard closed: the dive beside the list', { two: true, listShown: true, diveShown: true, route: href }, s);
  tab.ws.close();

  // ================================================================================================================
  // Phones keep what they did before (Christian, 1 December 2026): the tablet rules follow the device's smaller side, so a
  // phone held sideways is still a phone, with main's layout: from 768 dp the rail, the list and the dive side by side,
  // and the dive's two columns of cards in landscape.
  for (const [label, width, height] of [
    ['phone portrait', 390, 844],
    ['phone landscape', 844, 390],
    ['phone landscape', 915, 412],
  ]) {
    console.log(`Android ${label}, ${width}x${height}: as before`);
    const phone = await openTab(width, height, true, false, false, { theme: 'md' });
    await prepare(phone);
    await waitFor(phone, () => !!document.querySelector('#view-logbook a[href^="/dives/"]'));
    await sleep(800);
    const upright = height > width;
    s = await phone.run(panes);
    expect(`${label} ${width}x${height}: ${upright ? 'the bottom bar, no rail' : 'the rail, as before'}`, upright ? { bottomBar: true, rail: false, two: false } : { bottomBar: false, rail: true, two: true }, s);
    await phone.run(() => ([...document.querySelectorAll('#view-logbook a[href^="/dives/"]')].find((a) => a.getBoundingClientRect().top > 60 && a.getBoundingClientRect().width > 0)?.click(), 1));
    await waitFor(phone, () => !!document.querySelector('#view-logbook > .page-current.bc-dive-detail .bc-dive-detail--body'));
    await sleep(1200);
    s = await phone.run(panes);
    c = await phone.run(column);
    if (upright) {
      expect(`${label} ${width}x${height}: the phone page, « Température » in full on its chip, not the tablet column`, { oneColumn: false, temperature: 'Température' }, c);
    } else {
      expect(`${label} ${width}x${height}: the list and the dive side by side, as before`, { two: true, listShown: true, diveShown: true }, s);
      // A phone held sideways keeps the 360 dp list: the wider one of 15 December 2026 is for tablets only.
      expect(`${label} ${width}x${height}: the list 360 dp wide, as before`, { listWidth: 360 }, s);
      expect(`${label} ${width}x${height}: the tablet detail of before (no centred column, two columns of cards)`, { oneColumn: false, twoColumns: true }, c);
    }
    await snap(phone, `${label.replace(/\W+/g, '-')}-${width}x${height}-dive`);
    phone.ws.close();
  }
}
