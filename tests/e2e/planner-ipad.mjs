// SPDX-License-Identifier: GPL-2.0
// The planner on the iPad, the iPhone and the desktop (tasks 2026-12-01-474 and 2026-12-02-475), run by tests/e2e/navigation.mjs
// (`--planner-ipad-only`):
//  - no planner text names Subsurface, in any language; the note under the plan names the Bühlmann ZH-L16C model, on every look;
//  - iPad, landscape 1180 x 820 and portrait 820 x 1180: Outils shows the tools list under the blue header and the planner in
//    reading style: a bar with « Planificateur » centred, « Enregistrer » and « ⋯ » at the right, one centred column of 640 pt at
//    most, blue capital section titles in the Android tablet's order, white groups with 12 pt corners, 17 pt rows; the planned
//    profile on the page without a white group, the column's full width, its ceiling legend under it (task 475);
//  - a new dive shows « Date et heure » with the date, the time and the interval line on the iPad, the iPhone and the desktop;
//    from a starting dive they do not;
//  - on the desktop, « Date » and « Heure » just below « Partir de »; the graph's « Entrée » and « Sortie » follow the chosen time;
//  - (Christian's answers of 2 December 2026) the iPad's and the iPhone's decompression in one row opening a sheet; the iPad's
//    tools list titles in small grey capitals; the iPhone planner in iOS grouped rows like the iPad.
// With BC_SHOTS=<folder> each screen is also saved, for the side-by-side check with the mock-ups.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function plannerIpadFlows(h) {
  const { openTab, closeOtherTabs, sleep, shot, expect, tapText } = h;

  /** Polls the page until `check` is true. */
  const waitFor = async (tab, check, arg) => {
    for (let i = 0; i < 120; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  const snap = async (tab, name) => {
    if (process.env.BC_SHOTS) await shot(tab, `planner-${name}`);
  };

  // --- No planner text names Subsurface, in any language (the translation files themselves).
  const NOTE_FR = 'Calculé avec le modèle Bühlmann ZH-L16C. Un plan ne remplace ni la formation ni l’ordinateur de plongée.';
  const NOTE_FROM_DIVE_FR = 'Calculé avec le modèle Bühlmann ZH-L16C et la consommation mesurée sur la plongée de départ. Un plan ne remplace ni la formation ni l’ordinateur de plongée.';
  const named = {};
  for (const lang of ['fr', 'en', 'fr-CA']) {
    const json = JSON.parse(readFileSync(path.join(here, '../../app/src/i18n', `${lang}.json`), 'utf8'));
    const texts = JSON.stringify([json.plan ?? {}, json.plannerSettings ?? {}, json.desktopTools ?? {}]);
    named[lang] = /subsurface/i.test(texts);
  }
  expect('planner texts: none names Subsurface (plan, plannerSettings, desktopTools; fr, en, fr-CA)', { fr: false, en: false, 'fr-CA': false }, named);

  /** What the iPad's planner shows: the bar, the column, the section titles, the groups, the profile and the note. */
  const readIpad = () => {
    const page = document.querySelector('#view-tools > .page-current');
    const root = page?.querySelector('.bc-tools--pane .bc-planner-reading');
    const pane = page?.querySelector('.bc-tools--pane')?.getBoundingClientRect();
    const list = page?.querySelector('.bc-tools--list');
    const band = page?.querySelector('.bc-section-band');
    const bar = root?.querySelector('.bc-planner-reading--bar')?.getBoundingClientRect();
    const title = root?.querySelector('.bc-planner-reading--bar-title');
    const range = document.createRange();
    if (title) range.selectNodeContents(title);
    const tr = title ? range.getBoundingClientRect() : null;
    const save = root?.querySelector('.bc-planner-reading--save')?.getBoundingClientRect();
    const more = root?.querySelector('.bc-planner-reading--more')?.getBoundingClientRect();
    const column = root?.querySelector('.bc-planner-reading--column');
    const cr = column?.getBoundingClientRect();
    const cs = column ? getComputedStyle(column) : null;
    const inner = cr && cs ? cr.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) : 0;
    const titles = [...(root?.querySelectorAll('.bc-planner-reading--title') ?? [])];
    const groups = [...(root?.querySelectorAll('.bc-planner-reading--group') ?? [])];
    const chart = root?.querySelector('.bc-planner-reading--chart');
    const svg = chart?.querySelector('svg')?.getBoundingClientRect();
    /** The colour behind the chart, up to the column: a white group would show here. */
    let behind = 'none';
    for (let el = chart; el && el !== column; el = el.parentElement) {
      const bg = getComputedStyle(el).backgroundColor;
      if (bg !== 'rgba(0, 0, 0, 0)') behind = bg;
    }
    const legend = chart?.querySelector('.bc-planner-reading--legend');
    const label = root?.querySelector('.bc-planner-reading--group .bc-planner-reading--label');
    const notes = [...(root?.querySelectorAll('.bc-planner-reading--note') ?? [])];
    const last = column?.lastElementChild;
    return {
      list: !!list && list.getBoundingClientRect().width > 0,
      listUnderBand: !!list && !!band && list.getBoundingClientRect().top >= band.getBoundingClientRect().bottom - 30,
      selected: page?.querySelector('.bc-tools--selected')?.getAttribute('data-tool') ?? '',
      reading: !!root,
      oldTwoColumns: !!root?.querySelector('.bc-desktop-planner--body, .bc-desktop-planner--params'),
      barText: title?.textContent.trim() ?? '',
      barCentred: !!tr && !!pane && Math.abs(tr.left + tr.width / 2 - (pane.left + pane.width / 2)) < 3,
      barTop: !!bar && !!pane && Math.abs(bar.top - pane.top) < 2,
      saveText: root?.querySelector('.bc-planner-reading--save')?.textContent.trim() ?? '',
      saveRight: !!save && !!more && !!pane && save.left > pane.left + pane.width / 2 && more.left > save.right && pane.right - more.right < 24,
      columnMax: Math.round(inner),
      columnCentred: !!cr && !!pane && Math.abs(cr.left + cr.width / 2 - (pane.left + pane.width / 2)) < 2,
      titles: titles.map((x) => x.textContent.trim()).join('|'),
      titleStyle: titles[0] ? `${getComputedStyle(titles[0]).fontSize} ${getComputedStyle(titles[0]).color} ${getComputedStyle(titles[0]).textTransform}` : '',
      titleIcons: titles.every((x) => !!x.querySelector('svg')),
      groupsWhite: groups.length > 5 && groups.every((g) => getComputedStyle(g).backgroundColor === 'rgb(255, 255, 255)' && getComputedStyle(g).borderTopLeftRadius === '12px'),
      rowSize: label ? getComputedStyle(label).fontSize : '',
      profileOnPage: behind === 'none',
      profileFull: !!svg && !!cr && Math.abs(svg.width - inner) < 2,
      legendUnder: !!legend && !!svg && legend.getBoundingClientRect().top >= svg.bottom - 1 && legend.textContent.includes('Plafond de décompression'),
      date: !!root?.querySelector('.bc-planner-reading--when'),
      dateCapsules: [...(root?.querySelectorAll('.bc-planner-reading--when .bc-planner-reading--capsule') ?? [])].map((x) => !!x.textContent.trim()).join(','),
      interval: !!root?.querySelector('.bc-planner-reading--interval'),
      note: notes.length ? notes[notes.length - 1].textContent.trim() : '',
      noteLast: !!last && last.classList.contains('bc-planner-reading--disclaimer'),
      subsurface: /subsurface/i.test(root?.textContent ?? ''),
    };
  };

  const ORDER = 'Plongée de départ|Profil prévu|Date et heure|Niveaux|Gaz|Consommation (SAC)|Conditions|Décompression|Résultat|Volume nécessaire par gaz|Exposition à l’oxygène';

  for (const [name, width, height] of [
    ['landscape', 1180, 820],
    ['portrait', 820, 1180],
  ]) {
    console.log(`iPad ${name}, ${width}x${height}: Outils, the planner in reading style`);
    const tab = await openTab(width, height, true, false, false, { theme: 'ios' });
    await closeOtherTabs?.(tab.targetId);
    await tab.send('Page.bringToFront');
    await waitFor(tab, () => !!document.querySelector('#view-logbook > .page-master a[href^="/dives/"]'));
    await sleep(1200);
    // From 1180 pt the sidebar stays open, with no button (to-do #431).
    if (width < 1180) {
      await tab.run(() => ([...document.querySelectorAll('.view.tab-active .bc-sidebar-button')].find((x) => x.getBoundingClientRect().width > 0)?.click(), 1));
      await waitFor(tab, () => !!document.querySelector('#bc-sidebar.panel-in'));
      await sleep(400);
    }
    await tab.run(() => (document.querySelector('#bc-sidebar a[href="#tools"]')?.click(), 1));
    await waitFor(tab, () => !document.querySelector('#bc-sidebar.panel-in'));
    await waitFor(tab, () => !!document.querySelector('#view-tools .bc-planner-reading--disclaimer'));
    await sleep(800);
    // A plan with decompression stops, as in the mock-ups: the level typed in place, 30 m for 30 min.
    await tab.run(() => {
      const [depth, time] = document.querySelectorAll('#view-tools .bc-planner-reading--levels input');
      for (const [input, value] of [[depth, '30'], [time, '30']]) {
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return 1;
    });
    await waitFor(tab, () => !!document.querySelector('#view-tools .bc-planner-reading--legend'));
    await sleep(600);

    const s = await tab.run(readIpad);
    expect(`${name}: Outils shows the tools list under the blue header, the planner selected, the pane in reading style (no old two columns)`, { list: true, listUnderBand: true, selected: 'planner', reading: true, oldTwoColumns: false }, { list: s.list, listUnderBand: s.listUnderBand, selected: s.selected, reading: s.reading, oldTwoColumns: s.oldTwoColumns });
    expect(`${name}: the bar, « Planificateur » centred on the pane, « Enregistrer » and « ⋯ » at the right`, { barText: 'Planificateur', barCentred: true, barTop: true, saveText: 'Enregistrer', saveRight: true }, { barText: s.barText, barCentred: s.barCentred, barTop: s.barTop, saveText: s.saveText, saveRight: s.saveRight });
    expect(`${name}: one centred column of 640 pt at most`, { columnMax: Math.min(640, s.columnMax), columnCentred: true, under: true }, { columnMax: s.columnMax, columnCentred: s.columnCentred, under: s.columnMax <= 640 && s.columnMax > 400 });
    expect(`${name}: the sections in the Android tablet's order, blue capital 13 pt titles with icons, white groups with 12 pt corners, 17 pt rows`, { titles: ORDER, titleStyle: '13px rgb(17, 68, 119) uppercase', titleIcons: true, groupsWhite: true, rowSize: '17px' }, { titles: s.titles, titleStyle: s.titleStyle, titleIcons: s.titleIcons, groupsWhite: s.groupsWhite, rowSize: s.rowSize });
    expect(`${name}: (475) the planned profile on the page, no white group, the column's full width, the ceiling legend under it`, { profileOnPage: true, profileFull: true, legendUnder: true }, { profileOnPage: s.profileOnPage, profileFull: s.profileFull, legendUnder: s.legendUnder });
    expect(`${name}: a new dive shows « Date et heure », the date and the time in capsules, the interval line`, { date: true, dateCapsules: 'true,true', interval: true }, { date: s.date, dateCapsules: s.dateCapsules, interval: s.interval });
    expect(`${name}: the note names the Bühlmann ZH-L16C model, last in the column; nothing names Subsurface`, { note: NOTE_FR, noteLast: true, subsurface: false }, { note: s.note, noteLast: s.noteLast, subsurface: s.subsurface });
    await snap(tab, `ipad-${name}`);

    // The tools list's group titles in small grey capitals (Christian's answer of 2 December 2026, tablette-outils).
    const titles = await tab.run(() => {
      const all = [...document.querySelectorAll('#view-tools > .page-current .bc-tools--list .bc-tools--title')];
      const cs = all[0] ? getComputedStyle(all[0]) : null;
      return { texts: all.map((x) => x.textContent.trim()).join('|'), style: cs ? `${cs.fontSize} ${cs.fontWeight} ${cs.textTransform} ${cs.color}` : '' };
    });
    expect(`${name}: the tools list's titles « Plongée » and « Gaz » in small grey capitals`, { texts: 'Plongée|Gaz', style: '13px 600 uppercase rgb(108, 108, 112)' }, titles);

    // Décompression: one row « Bühlmann ZH-L16, GF 30/75 » with a chevron, opening the sheet of the model and its factors.
    const decoRow = () => {
      const rows = [...document.querySelectorAll('#view-tools .bc-planner-reading--deco')];
      return { rows: rows.length, text: rows[0]?.querySelector('.bc-planner-reading--value')?.textContent.trim() ?? '', chevron: !!rows[0]?.querySelector('.bc-planner-reading--chevron svg') };
    };
    expect(`${name}: Décompression is one row « Bühlmann ZH-L16, GF 30/75 » with a chevron`, { rows: 1, text: 'Bühlmann ZH-L16, GF 30/75', chevron: true }, await tab.run(decoRow));
    if (name === 'landscape') {
      await tab.run(() => (document.querySelector('#view-tools .bc-planner-reading--deco')?.click(), 1));
      await waitFor(tab, () => !!document.querySelector('.bc-planner-deco-sheet .bc-planner-deco-sheet--input'));
      await sleep(500);
      const sheet = await tab.run(() => ({
        title: document.querySelector('.bc-planner-deco-sheet .bc-md3-dialog--title, .bc-planner-deco-sheet h2')?.textContent.trim() ?? '',
        segments: document.querySelectorAll('.bc-planner-deco-sheet .bc-desktop-segments button, .bc-planner-deco-sheet .bc-desktop-segments [role="radio"]').length,
        inputs: [...document.querySelectorAll('.bc-planner-deco-sheet--input')].map((x) => x.value).join('/'),
      }));
      expect(`${name}: the sheet shows the model (Bühlmann | VPM-B) and the two gradient factors`, { title: 'Décompression', segments: 2, inputs: '30/75' }, sheet);
      await snap(tab, `ipad-${name}-deco-sheet`);
      await tab.run(() => {
        const high = document.querySelectorAll('.bc-planner-deco-sheet--input')[1];
        high.value = '85';
        high.dispatchEvent(new Event('input', { bubbles: true }));
        return 1;
      });
      await sleep(200);
      await tab.run(() => ([...document.querySelectorAll('.bc-planner-deco-sheet button')].find((b) => /^\s*OK\s*$/.test(b.textContent))?.click(), 1));
      await waitFor(tab, () => document.querySelector('#view-tools .bc-planner-reading--deco .bc-planner-reading--value')?.textContent.includes('30/85'));
      expect(`${name}: OK applies the factors to the plan's row`, 'Bühlmann ZH-L16, GF 30/85', (await tab.run(decoRow)).text);
    }
    // The whole column, for the side-by-side with tablette-planificateur-page.
    if (process.env.BC_SHOTS) {
      const full = await tab.run(() => Math.ceil(document.querySelector('#view-tools .bc-tools--pane').scrollHeight));
      await tab.send('Emulation.setDeviceMetricsOverride', { width, height: Math.min(full + 40, 4000), deviceScaleFactor: 1, mobile: true });
      await sleep(800);
      await shot(tab, `planner-ipad-${name}-full`);
      await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
      await sleep(800);
    }

    if (name === 'landscape') {
      // The wheels of the time open from the capsule; the time chosen moves the interval line's plan.
      await tab.run(() => ([...document.querySelectorAll('#view-tools .bc-planner-reading--capsule')][1]?.click(), 1));
      const wheels = await waitFor(tab, () => !!document.querySelector('.bc-wheel-dialog, .bc-wheel'));
      expect(`${name}: the time capsule opens the iOS wheels`, true, wheels);
      await snap(tab, `ipad-${name}-time-wheels`);
      await tab.run(() => ([...document.querySelectorAll('.bc-wheel-dialog button, .dialog button')].find((b) => /Annuler|Cancel/.test(b.textContent))?.click(), 1));
      await sleep(600);

      // From a starting dive: no date, no time, no interval line; the note says the consumption was measured.
      await tab.run(() => (document.querySelector('#view-tools .bc-planner-reading--start .bc-planner-reading--link')?.click(), 1));
      await waitFor(tab, () => document.querySelectorAll('.popup.modal-in .list li').length > 1);
      await sleep(600);
      await tab.run(() => (document.querySelectorAll('.popup.modal-in .list li a')[1]?.click(), 1));
      await waitFor(tab, () => !document.querySelector('.popup.modal-in') && !!document.querySelector('#view-tools .bc-planner-reading--start .bc-planner-reading--sub'));
      await waitFor(tab, () => document.querySelector('#view-tools .bc-planner-reading--disclaimer')?.textContent.includes('plongée de départ'));
      await sleep(600);
      const d = await tab.run(readIpad);
      expect(`${name}: from a starting dive, no date, no time, no interval line; the note of a plan from a dive`, { date: false, interval: false, note: NOTE_FROM_DIVE_FR, subsurface: false }, { date: d.date, interval: d.interval, note: d.note, subsurface: d.subsurface });
      await snap(tab, `ipad-${name}-from-dive`);
    }
    tab.ws.close();
  }

  // --- iPhone (Christian's answer of 2 December 2026): every section in iOS grouped rows, as the iPad; the date and the time of a
  // new dive in capsules, the interval line; the decompression in one row; the note.
  console.log('iPhone, 390x844: a new plan');
  const phone = await openTab(390, 844, true, false, false, { theme: 'ios' });
  await closeOtherTabs?.(phone.targetId);
  await waitFor(phone, () => !!document.querySelector('a[href^="/dives/"]'));
  await sleep(1200);
  await tapText(phone, '^\\s*Outils\\s*$', '.toolbar, .tabbar, body');
  await waitFor(phone, () => !!document.querySelector('#view-tools.tab-active'));
  await phone.run(() => (document.querySelector('#view-tools').f7View.router.navigate('/plan/new'), 1));
  await waitFor(phone, () => !!document.querySelector('#view-tools .page-current .bc-planner-reading--disclaimer') && !!document.querySelector('#view-tools .page-current .bc-planner-reading--interval'));
  await sleep(800);
  const iphone = await phone.run(() => {
    const page = document.querySelector('#view-tools .page-current');
    const groups = [...page.querySelectorAll('.bc-planner-reading--group')];
    const titles = [...page.querySelectorAll('.bc-planner-reading--title')];
    const label = page.querySelector('.bc-planner-reading--group .bc-planner-reading--label');
    return {
      titles: titles.map((x) => x.textContent.trim()).join('|'),
      titleStyle: titles[0] ? `${getComputedStyle(titles[0]).fontSize} ${getComputedStyle(titles[0]).color} ${getComputedStyle(titles[0]).textTransform}` : '',
      groupsWhite: groups.length > 5 && groups.every((g) => getComputedStyle(g).backgroundColor === 'rgb(255, 255, 255)' && getComputedStyle(g).borderTopLeftRadius === '12px'),
      rowSize: label ? getComputedStyle(label).fontSize : '',
      oldFields: !!page.querySelector('.bc-planner--fields, .bc-planner--pair, .bc-text-field'),
      rows: [...page.querySelectorAll('.bc-planner-reading--when .bc-planner-reading--label')].map((x) => x.textContent.trim()).join('|'),
      capsules: [...page.querySelectorAll('.bc-planner-reading--when .bc-planner-reading--capsule')].filter((x) => x.textContent.trim()).length,
      interval: !!page.querySelector('.bc-planner-reading--interval')?.textContent.trim(),
      deco: page.querySelector('.bc-planner-reading--deco .bc-planner-reading--value')?.textContent.trim() ?? '',
      note: page.querySelector('.bc-planner-reading--disclaimer')?.textContent.trim() ?? '',
      subsurface: /subsurface/i.test(page.textContent),
    };
  });
  expect("iPhone: every section in iOS grouped rows in the Android tablet's order (blue capital titles, white groups, 17 pt rows, no filled fields)", { titles: ORDER, titleStyle: '13px rgb(17, 68, 119) uppercase', groupsWhite: true, rowSize: '17px', oldFields: false }, { titles: iphone.titles, titleStyle: iphone.titleStyle, groupsWhite: iphone.groupsWhite, rowSize: iphone.rowSize, oldFields: iphone.oldFields });
  expect('iPhone: a new dive shows Date and Heure as iOS rows with their capsules, the interval line; the decompression in one row; the note', { rows: 'Date|Heure', capsules: 2, interval: true, deco: 'Bühlmann ZH-L16, GF 30/75', note: NOTE_FR, subsurface: false }, { rows: iphone.rows, capsules: iphone.capsules, interval: iphone.interval, deco: iphone.deco, note: iphone.note, subsurface: iphone.subsurface });
  // Several scrolls, for the side-by-side.
  if (process.env.BC_SHOTS) {
    for (const [i, part] of ['top', 'middle', 'result', 'end'].entries()) {
      await phone.run((k) => {
        const box = document.querySelector('#view-tools .page-current .page-content');
        box.scrollTop = k === 3 ? box.scrollHeight : k * 700;
        return 1;
      }, i);
      await sleep(500);
      await shot(phone, `planner-iphone-${part}`);
    }
    await phone.run(() => ((document.querySelector('#view-tools .page-current .page-content').scrollTop = 0), 1));
    await sleep(300);
  }
  await phone.run(() => (document.querySelector('#view-tools .page-current .bc-planner-reading--deco')?.click(), 1));
  expect('iPhone: the decompression row opens its sheet', true, await waitFor(phone, () => !!document.querySelector('.bc-planner-deco-sheet .bc-planner-deco-sheet--input')));
  await snap(phone, 'iphone-deco-sheet');
  await phone.run(() => ([...document.querySelectorAll('.bc-planner-deco-sheet button')].find((b) => /Annuler|Cancel/.test(b.textContent))?.click(), 1));
  await sleep(500);
  await phone.run(() => (document.querySelectorAll('#view-tools .page-current .bc-planner-reading--capsule')[0]?.click(), 1));
  expect('iPhone: the date capsule opens the iOS wheels', true, await waitFor(phone, () => !!document.querySelector('.bc-wheel-dialog, .bc-wheel')));
  phone.ws.close();

  // --- Desktop: « Date » and « Heure » just below « Partir de », the interval line, « Entrée » and « Sortie » following the time.
  console.log('Desktop, 1400x900: the planner');
  const desk = await openTab(1400, 900, false, false, true, { theme: 'md' });
  await closeOtherTabs?.(desk.targetId);
  await waitFor(desk, () => !!document.querySelector('a[href^="/dives/"], .bc-desktop-dive-row, [data-dive-id]'));
  await sleep(1500);
  await tapText(desk, '^\\s*Outils\\s*$', 'body');
  await waitFor(desk, () => !!document.querySelector('[data-tool="planner"]'));
  await desk.run(() => (document.querySelector('[data-tool="planner"]')?.click(), 1));
  await waitFor(desk, () => !!document.querySelector('.bc-desktop-planner--times') && !!document.querySelector('.bc-desktop-planner--interval'));
  await sleep(800);
  const readDesk = () => {
    const form = document.querySelector('.bc-desktop-planner--pair');
    const kids = [...(form?.children ?? [])];
    const labels = [...(form?.querySelectorAll('.bc-desktop-planner--when-label') ?? [])].map((x) => x.textContent.trim());
    const notes = [...document.querySelectorAll('.bc-desktop-planner--note')];
    return {
      order: kids.slice(0, 3).map((k) => (k.querySelector('.bc-desktop-field--label, .bc-desktop-planner--when-label')?.textContent ?? '').trim()).join('|'),
      labels: labels.join('|'),
      values: [...(form?.querySelectorAll('.bc-desktop-planner--when-box') ?? [])].map((x) => x.textContent.trim()),
      interval: document.querySelector('.bc-desktop-planner--interval')?.textContent.trim() ?? '',
      entry: document.querySelector('.bc-desktop-planner--entry')?.textContent.trim() ?? '',
      exit: document.querySelector('.bc-desktop-planner--exit')?.textContent.trim() ?? '',
      note: notes[notes.length - 1]?.textContent.trim() ?? '',
      subsurface: /subsurface/i.test(document.querySelector('.bc-desktop-planner')?.textContent ?? ''),
    };
  };
  const before = await desk.run(readDesk);
  expect('desktop: « Partir de », then « Date » and « Heure », the interval line under them, the note', { order: 'Partir de|Date|Heure', labels: 'Date|Heure', interval: true, note: NOTE_FR, subsurface: false }, { order: before.order, labels: before.labels, interval: !!before.interval, note: before.note, subsurface: before.subsurface });
  const timeOf = (text) => text.replace(/^\D+/, '');
  expect('desktop: « Entrée » is the chosen time', before.values[1], timeOf(before.entry));
  await snap(desk, 'desktop-before');
  // Two hours later through the time picker: « Entrée » and « Sortie » move by two hours.
  await desk.run(() => (document.querySelectorAll('.bc-desktop-planner--when-box')[1]?.click(), 1));
  const picker = await waitFor(desk, () => !!document.querySelector('.bc-time-picker, .bc-time-picker-dialog, [class*="time-picker"]'));
  expect('desktop: « Heure » opens the time picker', true, picker);
  await snap(desk, 'desktop-time-picker');
  // Two hours later, typed in the picker's keyboard mode, then OK.
  await desk.run(() => (document.querySelector('.bc-time-picker--mode')?.click(), 1));
  await waitFor(desk, () => !!document.querySelector('.bc-time-picker--box-input'));
  await desk.run((h) => {
    const input = document.querySelector('.bc-time-picker--box-input');
    input.value = String(h);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return 1;
  }, (Number(before.values[1].match(/\d+/)?.[0] ?? 0) + 2) % 24);
  await sleep(200);
  await desk.run(() => ([...document.querySelectorAll('.bc-time-picker button')].find((b) => /^\s*OK\s*$/.test(b.textContent))?.click(), 1));
  await waitFor(desk, (old) => document.querySelector('.bc-desktop-planner--entry')?.textContent.trim() !== old, before.entry);
  await sleep(600);
  const after = await desk.run(readDesk);
  const minutesOf = (text) => {
    const m = timeOf(text).match(/(\d{1,2})\D+(\d{2})/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  };
  const shift = (a, b) => (minutesOf(b) - minutesOf(a) + 1440) % 1440;
  expect('desktop: two hours later, the field, « Entrée » and « Sortie » move by two hours', { field: 120, entry: 120, exit: 120 }, { field: shift(before.values[1], after.values[1]), entry: shift(before.entry, after.entry), exit: shift(before.exit, after.exit) });
  await snap(desk, 'desktop-after');
  desk.ws.close();
}
