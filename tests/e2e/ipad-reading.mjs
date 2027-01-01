// SPDX-License-Identifier: GPL-2.0
// iPad (task 2026-12-01-470, with points 3 and 4 of task 2026-12-01-469), run by tests/e2e/navigation.mjs (`--ipad-reading-only`):
//  - every iPad screen opens with the sidebar folded behind a glass button at the top left of the list pane, which never covers
//    the pane's title; the button opens the sidebar over the list, with the mock-ups' line icons; the account popover opens
//    from the open sidebar; Back closes them; from 1180 pt wide (to-do #431) the sidebar stays open beside the views, with
//    no button, and the account popover opens from it;
//  - Carnet, Sites, Statistiques and Outils open with the blue header (gradient, grain, faint profile, wave): the title white
//    34 pt, the summary in #D4E2F2, the search field white 40 pt with 12 pt corners (Carnet, Sites); « ⋯ + » on the blue in the
//    bars' tint; Réglages has no blue header;
//  - Carnet: each year a grey title with the year only, then one white group with 12 pt corners; a trip is a row of it;
//  - the dive page in reading style: the header as wide as the pane (site 34 pt), then the tabs and the sections in one centred
//    column of 640 pt at most; no cards: blue capital section titles with an icon, white groups with 12 pt corners, rows of
//    44 pt at least with 17 pt labels; scrolled, the site's name in the middle of a solid bar and the tabs pinned under it;
//    Gaz keeps the drawn cylinders inside a white group and an iOS segmented control; Carte is centred on the site's pin;
//  - landscape 1180 x 820, portrait 820 x 1180 and the iPad mini 1133 x 744; the iPhone keeps its look.
// With BC_SHOTS=<folder> each screen is also saved as a screenshot, for the side-by-side check with the mock-ups.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function ipadReadingFlows(h) {
  const { openTab, closeOtherTabs, sleep, shot, expect, hardwareBack } = h;

  /** Polls the page until `check` is true. @param {any} tab @param {(a?: any) => boolean} check */
  const waitFor = async (tab, check, arg) => {
    for (let i = 0; i < 100; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  const snap = async (tab, name) => {
    if (process.env.BC_SHOTS) await shot(tab, `ipad-${name}`);
  };

  /** The sidebar, its button and the list pane of the current section. */
  const sidebar = () => {
    const panel = document.querySelector('#bc-sidebar');
    const nav = panel?.querySelector('.bc-nav-rail');
    const r = nav?.getBoundingClientRect();
    const view = document.querySelector('.view.tab-active');
    const button = [...(view?.querySelectorAll('.bc-sidebar-button') ?? [])].find((x) => x.getBoundingClientRect().width > 0);
    const b = button?.getBoundingClientRect();
    // The pane's title: the blue header's, the large title, or the bar's; the text itself, not its box.
    const titles = [...(view?.querySelectorAll('.bc-section-band--title, .title-large-text, .navbar .title') ?? [])].filter((x) => x.textContent.trim() && x.getBoundingClientRect().width > 0 && getComputedStyle(x).opacity !== '0' && getComputedStyle(x).visibility !== 'hidden');
    const covers = !!b && titles.some((x) => {
      const range = document.createRange();
      range.selectNodeContents(x);
      const tr = range.getBoundingClientRect();
      return tr.width > 0 && tr.left < b.right && tr.right > b.left && tr.top < b.bottom && tr.bottom > b.top;
    });
    return {
      open: !!panel?.classList.contains('panel-in'),
      shown: !!r && r.width > 0 && r.right > 0 && r.left < 1 && getComputedStyle(panel).display !== 'none',
      viewsLeft: Math.round(document.querySelector('.views')?.getBoundingClientRect().left ?? -1),
      button: !!b,
      buttonTopLeft: !!b && b.left < 24 && b.top < 24,
      buttonRound: !!b && Math.round(b.width) >= 40 && Math.round(b.height) >= 40,
      covers,
      thinIcons: panel?.querySelectorAll('.bc-nav-rail--item svg.bc-nav-icon--thin').length ?? 0,
      ipadClass: document.documentElement.classList.contains('bc-ipad'),
    };
  };

  /** The blue header of the current section's list pane. */
  const header = () => {
    const view = document.querySelector('.view.tab-active');
    const band = [...(view?.querySelectorAll('.bc-section-band--band') ?? [])].find((x) => x.getBoundingClientRect().width > 0);
    if (!band) return { band: false };
    const cs = getComputedStyle(band);
    const title = band.querySelector('.bc-section-band--title');
    const summary = band.querySelector('.bc-section-band--summary');
    const field = band.querySelector('.searchbar input, .bc-sites--band-search');
    const fr = field?.getBoundingClientRect();
    const right = [...(view?.querySelectorAll('.navbar .right .link') ?? [])].find((x) => x.getBoundingClientRect().width > 0);
    const br = band.getBoundingClientRect();
    return {
      band: true,
      gradient: /gradient/.test(cs.backgroundImage),
      grain: /svg/.test(cs.backgroundImage),
      profile: !!band.querySelector('.bc-section-band--profile'),
      wave: !!band.querySelector('.bc-section-band--wave'),
      title: title?.textContent.trim() ?? '',
      titleSize: title ? getComputedStyle(title).fontSize : '',
      titleWeight: title ? getComputedStyle(title).fontWeight : '',
      titleColour: title ? getComputedStyle(title).color : '',
      summaryColour: summary ? getComputedStyle(summary).color : '',
      field: !!field,
      fieldHeight: Math.round(fr?.height ?? 0),
      fieldRadius: field ? getComputedStyle(field).borderTopLeftRadius : '',
      fieldWhite: field ? /255, 255, 255/.test(getComputedStyle(field).backgroundColor) : false,
      buttonsTint: right ? getComputedStyle(right).color : '',
      buttonsOnBlue: !!right && right.getBoundingClientRect().top < br.bottom,
    };
  };

  /** The Carnet's list: the year titles, its groups and its trips. */
  const list = () => {
    const pane = document.querySelector('#view-logbook > .page-master');
    const years = [...(pane?.querySelectorAll('.bc-logbook--year-title') ?? [])];
    const first = pane?.querySelector('.bc-dive-row--card-first:not(.bc-dive-row--card-selected) .bc-dive-row--surface');
    const trips = [...(pane?.querySelectorAll('li.bc-trip-row--card') ?? [])];
    return {
      yearOnly: years.length > 0 && years.every((y) => /^\d{4}$/.test(y.textContent.trim())),
      // Grey: the secondary text's colour, not the ink of the rows.
      yearGrey: years.length > 0 && !['rgb(31, 33, 36)', 'rgb(0, 0, 0)'].includes(getComputedStyle(years[0]).color),
      groupRadius: first ? getComputedStyle(first).borderTopLeftRadius : '',
      groupWhite: first ? /255, 255, 255/.test(getComputedStyle(first).backgroundColor) : false,
      tripsInGroups: trips.every((x) => !x.classList.contains('bc-trip-row--gap-before')),
      tripsWhite: trips.every((x) => /255, 255, 255/.test(getComputedStyle(x.querySelector('.bc-trip-row--surface')).backgroundColor)),
    };
  };

  /** The selected dive's row. */
  const selectedColour = () => {
    const row = document.querySelector('#view-logbook > .page-master .bc-dive-row--card-selected .bc-dive-row--surface');
    return { selected: row ? getComputedStyle(row).backgroundColor : '' };
  };

  /** The dive page beside the list. */
  const dive = () => {
    const page = [...document.querySelectorAll('#view-logbook > .page.bc-dive-detail')].find((x) => /page-current/.test(x.className));
    if (!page) return { page: false };
    const pr = page.getBoundingClientRect();
    const fields = page.querySelector('.bc-desktop-dive-fields');
    const fr = fields?.getBoundingClientRect();
    const cards = [...page.querySelectorAll('.bc-desktop-dive-fields .bc-desktop-equipment-card')];
    const titles = [...page.querySelectorAll('.bc-desktop-dive-fields .bc-desktop-equipment-card--title')];
    const bodies = [...page.querySelectorAll('.bc-desktop-dive-fields .bc-desktop-equipment-card--body')];
    const rows = [...page.querySelectorAll('.bc-desktop-dive-fields :is(.bc-desktop-pick-field, .bc-desktop-edit-field:not(.bc-desktop-edit-field--multiline))')];
    const labels = [...page.querySelectorAll('.bc-desktop-dive-fields :is(.bc-desktop-pick-field--label, .bc-desktop-edit-field--label:not(.bc-sr-only))')].filter((x) => x.getBoundingClientRect().width > 0);
    const tabs = page.querySelector('.bc-dive-detail--tabs');
    const tr = tabs?.getBoundingClientRect();
    const site = page.querySelector('.bc-dive-detail--site');
    const hero = page.querySelector('.bc-dive-detail--hero')?.getBoundingClientRect();
    const white = (el) => /255, 255, 255/.test(getComputedStyle(el).backgroundColor);
    return {
      page: true,
      reading: page.classList.contains('bc-dive-detail--reading'),
      siteSize: site ? getComputedStyle(site).fontSize : '',
      heroFull: !!hero && Math.abs(hero.width - pr.width) <= 1,
      // The column's content (its 24 pt side margins are inside the element).
      column: !!fr && Math.round(fr.width - parseFloat(getComputedStyle(fields).paddingLeft) - parseFloat(getComputedStyle(fields).paddingRight)) <= 640,
      centred: !!fr && Math.abs(fr.left - pr.left - (pr.right - fr.right)) <= 2,
      tabsCentred: !!tr && Math.abs(tr.left - pr.left - (pr.right - tr.right)) <= 2,
      tabsCut: !tabs || tabs.scrollWidth > tabs.clientWidth + 1,
      noCards: cards.length > 0 && cards.every((c) => getComputedStyle(c).borderTopWidth === '0px' && !white(c)),
      titlesBlue: titles.length > 0 && titles.every((x) => getComputedStyle(x).color === 'rgb(17, 68, 119)' && getComputedStyle(x).textTransform === 'uppercase' && getComputedStyle(x).fontSize === '13px'),
      titlesIcon: titles.length > 0 && titles.every((x) => !!x.closest('header')?.querySelector('.bc-desktop-equipment-card--icon svg')),
      groups: bodies.length > 0 && bodies.every((x) => white(x) && getComputedStyle(x).borderTopLeftRadius === '12px'),
      rowsTall: rows.length > 0 && rows.every((x) => x.getBoundingClientRect().height >= 43.5),
      labels17: labels.length > 0 && labels.every((x) => getComputedStyle(x).fontSize === '17px'),
    };
  };

  /** Scrolled: the bar and the tabs. */
  const bar = () => {
    const page = [...document.querySelectorAll('#view-logbook > .page.bc-dive-detail')].find((x) => /page-current/.test(x.className));
    const navbar = page?.querySelector(':scope > .navbar');
    const nr = navbar?.getBoundingClientRect();
    const title = page?.querySelector('.bc-dive-detail--bar-title');
    const box = title?.getBoundingClientRect();
    const wrap = page?.querySelector('.bc-dive-detail--tabs-wrap')?.getBoundingClientRect();
    const content = page?.querySelector('.page-content');
    const top = content ? content.getBoundingClientRect().top + parseFloat(getComputedStyle(content).paddingTop) : 0;
    return {
      titleShown: !!title?.classList.contains('bc-dive-detail--bar-title-shown'),
      titleCentred: !!box && !!nr && Math.abs(box.left + box.width / 2 - (nr.left + nr.width / 2)) <= 4,
      solid: !!page?.classList.contains('bc-dive-detail--bar-solid'),
      tabsPinned: !!wrap && Math.abs(wrap.top - top) <= 2,
    };
  };

  /** The small title of the bar over a list pane with the blue header. */
  const smallTitle = () => {
    const view = document.querySelector('.view.tab-active');
    const bar = [...(view?.querySelectorAll('.navbar.bc-band-bar') ?? [])].find((x) => x.getBoundingClientRect().width > 0);
    const title = bar?.querySelector('.title');
    if (!bar || !title) return { shown: false };
    const range = document.createRange();
    range.selectNodeContents(title);
    const tr = range.getBoundingClientRect();
    const br = bar.getBoundingClientRect();
    return {
      shown: getComputedStyle(title).opacity === '1',
      text: title.textContent.trim(),
      size: getComputedStyle(title).fontSize,
      centred: Math.abs(tr.left + tr.width / 2 - (br.left + br.width / 2)) <= 4,
    };
  };
  const scrollList = async (tab, selector, top) => {
    await tab.run((sel, y) => (document.querySelector(sel)?.scrollTo({ top: y }), 1), selector, top);
    await sleep(600);
  };
  const goTab = async (tab, key) => {
    await tab.run((k) => (document.querySelector(`#view-logbook > .page-current.bc-dive-detail [role="tab"][data-tab="${k}"]`)?.click(), 1), key);
    await sleep(700);
  };
  const scrollDive = async (tab, top) => {
    await tab.run((y) => (document.querySelector('#view-logbook > .page-current.bc-dive-detail .page-content')?.scrollTo({ top: y }), 1), top);
    await sleep(500);
  };
  const openSidebar = async (tab) => {
    await tab.run(() => ([...document.querySelectorAll('.view.tab-active .bc-sidebar-button')].find((x) => x.getBoundingClientRect().width > 0)?.click(), 1));
    await waitFor(tab, () => !!document.querySelector('#bc-sidebar.panel-in'));
    await sleep(500);
  };
  /** Opens a section from the sidebar, open first unless it stays open (`docked`, to-do #431). */
  const section = async (tab, id, docked = false) => {
    if (!docked) await openSidebar(tab);
    await tab.run((x) => (document.querySelector(`#bc-sidebar a[href="#${x}"]`)?.click(), 1), id);
    await waitFor(tab, () => !document.querySelector('#bc-sidebar.panel-in'));
    await sleep(1500);
  };

  for (const [name, width, height] of [
    ['landscape', 1180, 820],
    ['portrait', 820, 1180],
    ['mini', 1133, 744],
  ]) {
    // From 1180 pt the sidebar stays open beside the views (to-do #431): the landscape size; portrait and the mini fold it.
    const docked = width >= 1180;
    const nav = docked ? 220 : 0;
    console.log(`iPad ${name}, ${width}x${height}: reading style, ${docked ? 'sidebar open beside the views' : 'folded sidebar'}, blue headers`);
    const tab = await openTab(width, height, true, false, false, { theme: 'ios' });
    await closeOtherTabs?.(tab.targetId);
    await tab.send('Page.bringToFront');
    await waitFor(tab, () => !!document.querySelector('#view-logbook > .page-master a[href^="/dives/"]'));
    await sleep(1500);

    // --- Carnet: the folded sidebar, the blue header, the list.
    let s = await tab.run(sidebar);
    if (docked) expect(`${name}: the sidebar open beside the views, not over them, no sidebar button, the mock-ups' line icons`, { ipadClass: true, open: false, shown: true, viewsLeft: 220, button: false, thinIcons: 6 }, s);
    else expect(`${name}: the sidebar folded, the views from the left edge, its round button at the top left of the list, not over the title`, { ipadClass: true, open: false, shown: false, viewsLeft: 0, button: true, buttonTopLeft: true, buttonRound: true, covers: false }, s);
    let b = await tab.run(header);
    expect(`${name}: Carnet's blue header (gradient, grain, profile, wave), the title white 34 pt bold, the summary #D4E2F2, the white 40 pt search field with 12 pt corners, « ⋯ + » on the blue in the bars' tint`, { band: true, gradient: true, grain: true, profile: true, wave: true, title: 'Carnet', titleSize: '34px', titleWeight: '700', titleColour: 'rgb(255, 255, 255)', summaryColour: 'rgb(212, 226, 242)', field: true, fieldHeight: 40, fieldRadius: '12px', fieldWhite: true, buttonsTint: 'rgb(17, 68, 119)', buttonsOnBlue: true }, b);
    expect(`${name}: each year a grey title with the year only, one white group with 12 pt corners, the trips rows of their year's group`, { yearOnly: true, yearGrey: true, groupRadius: '12px', groupWhite: true, tripsInGroups: true, tripsWhite: true }, await tab.run(list));
    await snap(tab, `${name}-carnet`);
    expect(`${name}: at the top, no small title in the bar`, { shown: false }, await tab.run(smallTitle));
    await scrollList(tab, '#view-logbook > .page-master .page-content', 400);
    expect(`${name}: the list scrolled, the bar shows « Carnet » small and centred`, { shown: true, text: 'Carnet', size: '17px', centred: true }, await tab.run(smallTitle));
    await snap(tab, `${name}-carnet-scrolled`);
    await scrollList(tab, '#view-logbook > .page-master .page-content', 0);

    // --- The sidebar over the list, its icons, the account popover from it, Back.
    if (!docked) {
      await openSidebar(tab);
      s = await tab.run(sidebar);
      expect(`${name}: the button opens the sidebar over the list, the views stay where they are, the mock-ups' line icons`, { open: true, shown: true, viewsLeft: 0, thinIcons: 6 }, s);
      await snap(tab, `${name}-sidebar`);
    }
    await tab.run(() => (/** @type {HTMLElement} */ (document.querySelector('#bc-sidebar .bc-nav-rail-account'))?.click(), 1));
    await waitFor(tab, () => !!document.querySelector('.popover.bc-account-popover.modal-in'));
    await sleep(500);
    const pop = await tab.run(() => ({ popover: !!document.querySelector('.popover.bc-account-popover.modal-in'), open: !!document.querySelector('#bc-sidebar.panel-in') }));
    expect(`${name}: the account popover opens from the open sidebar`, { popover: true, open: !docked }, pop);
    await snap(tab, `${name}-account`);
    await hardwareBack(tab);
    await sleep(500);
    if (docked) {
      s = await tab.run(sidebar);
      const gone = await tab.run(() => !document.querySelector('.popover.bc-account-popover.modal-in'));
      expect(`${name}: Back closes the popover, the sidebar stays open`, { gone: true, open: false, shown: true }, { gone, open: s.open, shown: s.shown });
    } else {
      await hardwareBack(tab);
      await waitFor(tab, () => !document.querySelector('#bc-sidebar.panel-in'));
      await sleep(500);
      s = await tab.run(sidebar);
      expect(`${name}: Back closes the popover, then the sidebar`, { open: false, shown: false }, s);
    }

    // --- The dive page in reading style.
    await tab.run(() => ([...document.querySelectorAll('#view-logbook > .page-master a[href^="/dives/"]')].find((a) => /Memphr/.test(a.textContent))?.click(), 1));
    await waitFor(tab, () => !!document.querySelector('#view-logbook > .page-current.bc-dive-detail .bc-desktop-dive-fields'));
    await sleep(1200);
    expect(`${name}: the selected dive #D4E2F2`, { selected: 'rgb(212, 226, 242)' }, await tab.run(selectedColour));
    // The list 30 % wider in landscape (Christian, 15 December 2026, over tablette-carnet's 340 pt): 442 pt; 320 in portrait.
    const panes = await tab.run(() => {
      const list = document.querySelector('#view-logbook > .page-master')?.getBoundingClientRect();
      const page = [...document.querySelectorAll('#view-logbook > .page.bc-dive-detail')].find((x) => /page-current/.test(x.className))?.getBoundingClientRect();
      return { list: Math.round(list?.width ?? -1), diveLeft: Math.round(page?.left ?? -1), diveWidth: Math.round(page?.width ?? -1) };
    });
    const listWidth = height > width ? 320 : 442;
    expect(`${name}: the list ${listWidth} pt wide, the dive the rest`, { list: listWidth, diveLeft: nav + listWidth, diveWidth: width - nav - listWidth }, panes);
    await goTab(tab, 'info');
    await scrollDive(tab, 0);
    const d = await tab.run(dive);
    expect(`${name}: the dive in reading style, the header as wide as the pane with the site in 34 pt, the tabs and the sections in one centred column of 640 pt at most, no tab cut`, { reading: true, siteSize: '34px', heroFull: true, column: true, centred: true, tabsCentred: true, tabsCut: false }, d);
    expect(`${name}: no cards, blue capital section titles with their icon, white groups with 12 pt corners, rows of 44 pt and 17 pt labels`, { noCards: true, titlesBlue: true, titlesIcon: true, groups: true, rowsTall: true, labels17: true }, d);
    await snap(tab, `${name}-dive`);
    // Without « Plongée invalide » (to-do 27) this dive's Informations tab is 86 pt too short in portrait to scroll the tabs
    // up to the bar: a spacer, removed afterwards, gives the pane the room the check needs.
    await tab.run(() => {
      const content = document.querySelector('#view-logbook > .page-current.bc-dive-detail .page-content');
      const spacer = document.createElement('div');
      spacer.id = 'bc-e2e-spacer';
      spacer.style.height = '400px';
      content?.append(spacer);
      return 1;
    });
    await scrollDive(tab, 700);
    expect(`${name}: scrolled, the site's name in the middle of a solid bar, the tabs pinned under it`, { titleShown: true, titleCentred: true, solid: true, tabsPinned: true }, await tab.run(bar));
    await snap(tab, `${name}-dive-scrolled`);
    await tab.run(() => (document.getElementById('bc-e2e-spacer')?.remove(), 1));
    await scrollDive(tab, 3000);
    await snap(tab, `${name}-dive-end`);

    await goTab(tab, 'equipment');
    expect(`${name}, Équipement: the same reading style`, { noCards: true, titlesBlue: true, groups: true, column: true }, await tab.run(dive));
    // Protection thermique (task 2026-12-02-476): no « Combinaison | Étanche » choice; the suit in iOS rows, a red ⊖ on its row
    // or « Ajouter une combinaison » as the last row (the adding and removing are tests/e2e/dive-suit.mjs).
    const protection = () => {
      const card = document.querySelector('#view-logbook > .page-current.bc-dive-detail [data-card="protection"]');
      const suit = card?.querySelector('.bc-dive-worn-rows[data-field="suit"]');
      const rows = [...(suit?.querySelectorAll('.bc-dive-worn-rows--row:not(.bc-dive-worn-rows--add-row)') ?? [])];
      const add = suit?.querySelector('.bc-dive-worn-rows--add-row');
      return {
        choice: !!card?.querySelector('[data-field="protection"], .bc-button-group'),
        iosRows: !!suit?.classList.contains('bc-dive-worn-rows--ios'),
        suitRow: rows.length ? rows.every((r) => !!r.querySelector('.bc-dive-worn-rows--minus')) : add?.textContent?.trim() === 'Ajouter une combinaison',
      };
    };
    expect(`${name}, Équipement: no « Combinaison | Étanche » choice; the suit as an iOS row`, { choice: false, iosRows: true, suitRow: true }, await tab.run(protection));
    // The weights as rows: one weight added, then « Lest total » and its row.
    await tab.run(() => (/** @type {HTMLElement} */ (document.querySelector('#view-logbook > .page-current.bc-dive-detail .bc-desktop-weights--add-row'))?.click(), 1));
    await sleep(500);
    await tab.run(() => {
      const input = /** @type {HTMLInputElement|null} */ (document.querySelector('#view-logbook > .page-current.bc-dive-detail .bc-desktop-weights--input'));
      if (!input) return 0;
      input.value = '5';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      /** @type {HTMLElement|null} */ (document.querySelector('#view-logbook > .page-current.bc-dive-detail .bc-desktop-weights--confirm'))?.click();
      return 1;
    });
    await waitFor(tab, () => !!document.querySelector('#view-logbook > .page-current.bc-dive-detail .bc-desktop-weights--total-row'));
    const weights = await tab.run(() => {
      const box = document.querySelector('#view-logbook > .page-current.bc-dive-detail .bc-desktop-weights--rows');
      const rows = [...(box?.querySelectorAll('.bc-desktop-weights--row') ?? [])];
      return {
        rows: rows.length >= 3,
        total: !!box?.querySelector('.bc-desktop-weights--total-row strong'),
        add: !!box?.querySelector('.bc-desktop-weights--add-row'),
        tall: rows.length > 0 && rows.every((x) => x.getBoundingClientRect().height >= 43.5),
        chips: !!box?.querySelector('.bc-desktop-weights--chip'),
      };
    });
    expect(`${name}, Équipement: the weights as rows, « Lest total », each weight with its chevron, « Ajouter »; no chips`, { rows: true, total: true, add: true, tall: true, chips: false }, weights);
    await snap(tab, `${name}-dive-equipment`);

    await goTab(tab, 'gas');
    const gas = await tab.run(() => {
      const page = document.querySelector('#view-logbook > .page-current.bc-dive-detail');
      const cards = page?.querySelector('.bc-desktop-gas-cards');
      const group = cards?.closest('.bc-desktop-dive-fields--card');
      const mode = page?.querySelector('[data-field="divemode"] .bc-button-group');
      const title = page?.querySelector('.bc-desktop-dive-fields--reading-title');
      return {
        cylinders: !!cards && cards.querySelectorAll('svg').length > 0,
        inWhiteGroup: !!group && /255, 255, 255/.test(getComputedStyle(group).backgroundColor) && getComputedStyle(group).borderTopLeftRadius === '12px',
        segmented: !!mode && !mode.classList.contains('bc-button-group--outlined') && !mode.classList.contains('bc-button-group--rail'),
        title: title?.textContent.trim() ?? '',
        titleCaps: !!title && getComputedStyle(title).textTransform === 'uppercase',
      };
    });
    expect(`${name}, Gaz: the drawn cylinders inside a white group, the dive type as an iOS segmented control, « Bouteilles » as a section title`, { cylinders: true, inWhiteGroup: true, segmented: true, title: 'Bouteilles', titleCaps: true }, gas);
    await scrollDive(tab, 3000);
    await snap(tab, `${name}-dive-gas`);

    await goTab(tab, 'notes');
    expect(`${name}, Notes: the same reading style`, { noCards: true, titlesBlue: true, column: true }, await tab.run(dive));
    expect(`${name}, Notes: the help line under the group`, { help: true }, await tab.run(() => ({ help: !!document.querySelector('#view-logbook > .page-current.bc-dive-detail .bc-desktop-dive-fields--notes-help')?.textContent.trim() })));
    await snap(tab, `${name}-dive-notes`);

    await goTab(tab, 'map');
    await waitFor(tab, () => !!document.querySelector('#view-logbook > .page-current.bc-dive-detail .bc-desktop-dive-fields--map .maplibregl-marker'));
    await sleep(1500);
    const map = await tab.run(() => {
      const box = document.querySelector('#view-logbook > .page-current.bc-dive-detail .bc-desktop-dive-fields--map .maplibregl-canvas')?.getBoundingClientRect();
      const marker = document.querySelector('#view-logbook > .page-current.bc-dive-detail .bc-desktop-dive-fields--map .maplibregl-marker');
      if (!box || !marker) return { map: !!box, marker: !!marker };
      const m = marker.getBoundingClientRect();
      // The pin's point is at the bottom middle of its marker, or its middle (MapLibre's anchors).
      const centreX = Math.abs(m.left + m.width / 2 - (box.left + box.width / 2)) <= 3;
      const centreY = box.top + box.height / 2 >= m.top - 3 && box.top + box.height / 2 <= m.bottom + 3;
      return { map: true, marker: true, centred: centreX && centreY };
    });
    expect(`${name}, Carte: the map centred on the site's pin`, { map: true, marker: true, centred: true }, map);
    await scrollDive(tab, 3000);
    await snap(tab, `${name}-dive-map`);
    await goTab(tab, 'info');

    // --- The other sections: the blue header on Sites, Statistiques and Outils, none on Réglages; the button never over a title.
    for (const [id, title, field] of [
      ['sites', 'Sites', true],
      ['statistics', 'Statistiques', false],
      ['tools', 'Outils', false],
    ]) {
      await section(tab, id, docked);
      s = await tab.run(sidebar);
      if (docked) expect(`${name}, ${title}: the sidebar open beside the views, no sidebar button`, { open: false, shown: true, viewsLeft: 220, button: false }, s);
      else expect(`${name}, ${title}: the sidebar folded, its button at the top left, not over the title`, { open: false, button: true, buttonTopLeft: true, covers: false }, s);
      b = await tab.run(header);
      expect(`${name}, ${title}: the blue header, the title white 34 pt, the summary #D4E2F2${field ? ', the white 40 pt search field with 12 pt corners' : ''}`, { band: true, gradient: true, wave: true, title, titleSize: '34px', titleColour: 'rgb(255, 255, 255)', summaryColour: 'rgb(212, 226, 242)', ...(field ? { field: true, fieldHeight: 40, fieldRadius: '12px', fieldWhite: true } : {}) }, b);
      await snap(tab, `${name}-${id}`);
      expect(`${name}, ${title}: at the top, no small title in the bar`, { shown: false }, await tab.run(smallTitle));
      if (id !== 'tools') {
        const scroller = id === 'sites' ? '#view-sites .bc-sites--scroll' : '#view-statistics > .page-master .page-content';
        // A list shorter than its pane (Sites upright) cannot take its header under the bar: nothing to check there.
        const room = await tab.run((sel) => { const el = document.querySelector(sel); return el ? el.scrollHeight - el.clientHeight : 0; }, scroller);
        if (room < 160) {
          console.log(`  (${name}, ${title}: the list does not scroll, no small title to check)`);
        } else {
          await scrollList(tab, scroller, 500);
          expect(`${name}, ${title}: scrolled, the bar shows « ${title} » small and centred`, { shown: true, text: title, size: '17px', centred: true }, await tab.run(smallTitle));
          await snap(tab, `${name}-${id}-scrolled`);
          await scrollList(tab, scroller, 0);
        }
      }
      if (id === 'statistics') {
        const filter = await tab.run(() => {
          const right = [...document.querySelectorAll('#view-statistics .navbar .right')].find((x) => x.getBoundingClientRect().width > 0);
          const link = right?.querySelector('.link');
          const cs = right ? getComputedStyle(right) : null;
          return { text: link?.textContent.trim() ?? '', white: !!link && getComputedStyle(link).color === 'rgb(255, 255, 255)', bubble: !!cs && (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.boxShadow !== 'none') };
        });
        expect(`${name}, Statistiques: « Filtre libre » as white text on the blue, no bubble`, { text: 'Filtre libre', white: true, bubble: false }, filter);
      }
      if (id === 'tools') {
        const tools = await tab.run(() => {
          const page = document.querySelector('#view-tools > .page-current');
          const list = page?.querySelector('.bc-tools--list')?.getBoundingClientRect();
          const pane = page?.querySelector('.bc-tools--pane')?.getBoundingClientRect();
          return {
            split: !!page?.classList.contains('bc-tools--split'),
            sideBySide: !!list && !!pane && pane.left >= list.right - 1 && pane.width > 300,
            selected: page?.querySelector('.bc-tools--selected')?.getAttribute('data-tool') ?? '',
            planner: !!page?.querySelector('.bc-tools--pane .bc-desktop-planner'),
            route: (document.querySelector('#view-tools')?.f7View?.router?.currentRoute?.url ?? '').replace(/\?.*$/, ''),
          };
        });
        // Christian, 1 December 2026 (tablette-outils): the planner in the pane until another tool is chosen, on the same route.
        await waitFor(tab, () => !!document.querySelector('#view-tools > .page-current .bc-tools--pane .bc-desktop-planner'));
        expect(`${name}, Outils: the tools list and the planner side by side from the start, on the Outils route`, { split: true, sideBySide: true, selected: 'planner', planner: true, route: '/tools/' }, { ...tools, planner: await tab.run(() => !!document.querySelector('#view-tools > .page-current .bc-tools--pane .bc-desktop-planner')) });
        await snap(tab, `${name}-tools-planner`);
        await tab.run(() => (/** @type {HTMLElement|null} */ (document.querySelector('#view-tools > .page-current [data-tool="eadMod"]'))?.click(), 1));
        await sleep(800);
        expect(`${name}, Outils: another tool opens in the pane, the list stays`, { split: true, sideBySide: true, selected: 'eadMod' }, await tab.run(() => {
          const page = document.querySelector('#view-tools > .page-current');
          const list = page?.querySelector('.bc-tools--list')?.getBoundingClientRect();
          const pane = page?.querySelector('.bc-tools--pane')?.getBoundingClientRect();
          return { split: !!page?.classList.contains('bc-tools--split'), sideBySide: !!list && !!pane && pane.left >= list.right - 1, selected: page?.querySelector('.bc-tools--selected')?.getAttribute('data-tool') ?? '' };
        }));
        await snap(tab, `${name}-tools-eadmod`);
      }
    }
    // À propos: a section like Réglages, the sidebar button and no back arrow.
    await section(tab, 'about', docked);
    s = await tab.run(sidebar);
    const about = await tab.run(() => {
      const page = [...document.querySelectorAll('.page.bc-about')].find((x) => x.getBoundingClientRect().width > 0 && /page-current/.test(x.className));
      const back = page?.querySelector('.navbar .left a.back');
      return { about: !!page, back: !!back && back.getBoundingClientRect().width > 0, button: !!page?.querySelector('.navbar .bc-sidebar-button') };
    });
    expect(`${name}, À propos: ${docked ? 'no sidebar button' : 'the sidebar button at the top left'}, no back arrow`, { about: true, back: false, button: !docked }, about);
    if (docked) expect(`${name}, À propos: the sidebar open beside the views`, { open: false, shown: true }, s);
    else expect(`${name}, À propos: the sidebar folded, its button not over the title`, { open: false, covers: false }, s);
    await snap(tab, `${name}-about`);
    await section(tab, 'settings', docked);
    s = await tab.run(sidebar);
    if (docked) expect(`${name}, Réglages: the sidebar open beside the views, no sidebar button`, { open: false, shown: true, button: false }, s);
    else expect(`${name}, Réglages: the sidebar folded, its button at the top left, not over the title`, { open: false, button: true, buttonTopLeft: true, covers: false }, s);
    expect(`${name}, Réglages: no blue header`, { band: false }, await tab.run(header));
    await snap(tab, `${name}-settings`);
    tab.ws.close();
  }

  // ================================================================================================================
  console.log('iPhone, 390x844: no folded sidebar, the blue band of the phones (6 December 2026), the year titles alone');
  const phone = await openTab(390, 844, true, false, false, { theme: 'ios' });
  await closeOtherTabs?.(phone.targetId);
  await waitFor(phone, () => !!document.querySelector('#view-logbook a[href^="/dives/"]'));
  await sleep(1200);
  const p = await phone.run(() => ({
    ipadClass: document.documentElement.classList.contains('bc-ipad'),
    sidebarButton: !!document.querySelector('.bc-sidebar-button'),
    band: !!document.querySelector('#view-logbook .bc-section-band--band'),
    iosHeader: !!document.querySelector('#view-logbook .bc-section-band--ios'),
    yearOnly: /^\d{4}$/.test(document.querySelector('#view-logbook .bc-logbook--year-title')?.textContent?.trim() ?? ''),
  }));
  // The year title alone, as on Android (Christian, 6 December 2026), no longer « 2026 · 4 plongées ».
  expect('iPhone: no iPad class, no sidebar button, the blue band, the year alone « 2026 »', { ipadClass: false, sidebarButton: false, band: true, iosHeader: false, yearOnly: true }, p);
  phone.ws.close();
}
