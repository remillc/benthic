// SPDX-License-Identifier: GPL-2.0
// The equipment pieces against the per-type mock-ups (task 2026-11-30-452, docs/mockups/equipement), run by
// tests/e2e/navigation.mjs (`--piece-mockups-only`), on a phone (390x844), a tablet (1280x800) and the desktop (1400x900):
//  - the six types with a reminder (regulator, dry suit, cylinder, rebreather, O2 cells, BCD) show « Historique d'entretien » on
//    their sheet, with « Noter un entretien » and, once there are entries, « Exporter l'historique »; a mask, fins and a light do not;
//  - on « Modifier la pièce » every field, select, segmented group, switch row and date field starts at the same left edge;
//  - the segmented groups are 40 px high with 20 px corners, a 1 px outline, the chosen side pale blue; full width on a phone,
//    as wide as their content (each button at least 120) on a tablet and the desktop;
//  - the cylinder piece shows the cylinder icon, filled white, in the list, on its sheet and in the « Type de pièce » select.
// With BC_SHOTS=<folder>: a screenshot of each screen.

/**
 * @param {object} h the harness of navigation.mjs, with openPlusTab and shot
 */
export async function pieceMockupsFlows(h) {
  const { openPlusTab, sleep, expect, shot } = h;
  const wait = async (tab, check, arg) => {
    for (let i = 0; i < 80; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  const open = async (tab, path) => {
    await tab.run(async (p) => (await import('/src/lib/navigation.svelte.js')).openOver(p), path);
    await sleep(1100);
  };
  // Back, then the views at rest: a page opened while the Back still ran was dropped by the router guard.
  const back = async (tab) => {
    await tab.run(() => window.dispatchEvent(new Event('bc:back')));
    await sleep(500);
    await h.atRest(tab);
  };

  for (const [label, width, height, mobile, desktop] of /** @type {const} */ ([
    ['phone', 390, 844, true, false],
    ['tablet', 1280, 800, false, false],
    ['desktop', 1400, 900, false, true],
  ])) {
    if (process.env.BC_PIECE_DEVICE && process.env.BC_PIECE_DEVICE !== label) continue;
    console.log(`${label}, ${width}x${height}: the equipment pieces against the mock-ups`);
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme: 'md' });
    const ids = await tab.run(async () => {
      const { change, loadInventory } = await import('/src/lib/inventory.svelte.js');
      await loadInventory();
      const out = {};
      const make = async (key, piece) => (out[key] = (await change((inv) => inv.saveGear(piece))).id);
      await make('regulator', { type: 'regulator', name: 'Apeks probe', brand: 'Apeks', model: 'XTX50', serial: 'AP-1', purchasedOn: '2019-04-02', details: { regulatorType: 'diaphragm', connection: 'din', secondStages: '2', nitrox: 'yes' } });
      await make('suit', { type: 'suit', name: 'Dry probe', details: { suitType: 'dry' } });
      await make('cylinder', { type: 'cylinder', name: 'AL80 probe' });
      await make('rebreather', { type: 'rebreather', name: 'Rebreather probe' });
      await make('o2Cells', { type: 'o2Cells', name: 'Cells probe' });
      await make('bcd', { type: 'bcd', name: 'BCD probe' });
      await make('mask', { type: 'mask', name: 'Mask probe' });
      await make('fins', { type: 'fins', name: 'Fins probe' });
      await make('light', { type: 'light', name: 'Light probe' });
      // Retired pieces (task 2026-12-02-479): bought 7 years and 9 months before, without a purchase date, and within a month.
      await make('retiredOld', { type: 'mask', name: 'Retired old probe', purchasedOn: '2016-06-04', retired: true, retiredOn: '2024-03-04', retiredReason: 'sold' });
      await make('retiredUndated', { type: 'mask', name: 'Retired undated probe', retired: true, retiredOn: '2024-03-04' });
      await make('retiredRecent', { type: 'mask', name: 'Retired recent probe', purchasedOn: '2024-02-20', retired: true, retiredOn: '2024-03-04' });
      // Two entries on the regulator: a service by a shop, with a cost and a note, then an adjustment by the diver.
      const g = out.regulator;
      await change((inv) => inv.noteMaintenance({ gearId: g, task: 'service' }, { kind: 'service', doneOn: '2025-04-05', doneBy: 'Plongée Laurentides', cost: 160, notes: 'Révision complète.' }));
      await change((inv) => inv.noteMaintenance({ gearId: g, task: 'service' }, { kind: 'adjustment', doneOn: '2025-06-10', doneBy: '', cost: null, notes: 'Pression réglée.' }));
      return out;
    });

    // 1. The history on the sheet.
    const sheet = (tab) =>
      tab.run(() => {
        const live = [...document.querySelectorAll('.bc-piece-history')].find((e) => !e.closest('.bc-pane-opening'));
        return {
          section: !!live,
          title: live?.querySelector('.bc-piece-history--title')?.textContent.trim() ?? '',
          note: !!live?.querySelector('.bc-piece-history--head .bc-piece-history--button'),
          exportButton: !!live?.querySelector('.bc-piece-history--export'),
          entries: [...(live?.querySelectorAll('.bc-piece-history--entry') ?? [])].map((e) => `${e.querySelector('.bc-piece-history--kind')?.textContent.trim()} | ${e.querySelector('.bc-piece-history--line')?.textContent.trim()}`),
          empty: !!live?.querySelector('.bc-piece-history--none'),
        };
      });
    const texts = await tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      const { formatDate } = await import('/src/lib/format.js');
      return { d1: formatDate('2025-06-10'), d2: formatDate('2025-04-05'), title: t('maintenance.piece.history'), by: t('maintenance.piece.byYou'), service: t('maintenance.kind.service'), adjustment: t('maintenance.kind.adjustment') };
    });
    await open(tab, `/profile/gear/${ids.regulator}`);
    await wait(tab, () => !!document.querySelector('.bc-piece-history'));
    await sleep(300);
    const reg = await sheet(tab);
    expect(`${label}: a regulator's sheet shows the history with the note and export buttons`, { section: true, title: texts.title, note: true, exportButton: true, empty: false }, reg);
    expect(`${label}: the entries are newest first, « par vous » when the diver did it, the shop and the cost otherwise`, { first: `${texts.adjustment} | ${texts.d1} · ${texts.by}`, second: `${texts.service} | ${texts.d2} · par Plongée Laurentides · 160` }, { first: reg.entries[0], second: reg.entries[1] });
    if (process.env.BC_SHOTS) await shot(tab, `piece-history-${label}`);
    await back(tab);
    for (const key of ['suit', 'cylinder', 'rebreather', 'o2Cells', 'bcd']) {
      await open(tab, `/profile/gear/${ids[key]}`);
      await wait(tab, () => !!document.querySelector('.bc-piece-page .bc-piece-page--name'));
      await sleep(300);
      expect(`${label}: a ${key} sheet shows the history (empty: the note button only)`, { section: true, note: true, exportButton: false, empty: true }, await sheet(tab));
      await back(tab);
    }
    for (const key of ['mask', 'fins', 'light']) {
      await open(tab, `/profile/gear/${ids[key]}`);
      await wait(tab, () => !!document.querySelector('.bc-piece-page .bc-piece-page--name'));
      await sleep(300);
      expect(`${label}: a ${key} sheet has no history`, { section: false }, await sheet(tab));
      await back(tab);
    }

    // 2 and 3. The form of the regulator: the left edges and the segments.
    await open(tab, `/profile/gear/${ids.regulator}/edit`);
    await wait(tab, () => document.querySelectorAll('.bc-piece-edit--segments').length >= 2);
    await sleep(500);
    const form = await tab.run(() => {
      const page = [...document.querySelectorAll('.bc-piece-edit')].find((p) => !p.closest('.bc-pane-opening')) ?? document;
      const left = (el) => Math.round(el.getBoundingClientRect().left * 10) / 10;
      // Every field of the form: its visible box (a text field, a select, a segmented group's label, a switch row, a date field).
      const boxes = [
        ...page.querySelectorAll('.bc-text-field--box, .bc-select-field--box, .bc-button-field--box, .bc-switch-field, .bc-piece-edit--segments-label'),
      ].filter((e) => e.getBoundingClientRect().width > 0);
      const groups = [...page.querySelectorAll('.bc-piece-edit--segments .bc-button-group')];
      const first = groups[0];
      const container = first?.parentElement?.getBoundingClientRect();
      const css = first ? getComputedStyle(first) : null;
      const chosen = first?.querySelector('.bc-button-group--selected');
      const chosenCss = chosen ? getComputedStyle(chosen) : null;
      const buttons = [...(first?.querySelectorAll('.bc-button-group--button') ?? [])];
      return {
        lefts: boxes.map((e) => `${e.className.split(' ')[0]}@${left(e)}`),
        distinct: [...new Set(boxes.map(left))],
        groups: groups.length,
        height: first?.getBoundingClientRect().height,
        radius: css?.borderTopLeftRadius,
        outline: css ? `${css.borderTopWidth} ${css.borderTopStyle}` : '',
        outlineColor: css?.borderTopColor,
        chosenBackground: chosenCss?.backgroundColor,
        chosenWeight: chosenCss?.fontWeight,
        check: !!chosen?.querySelector('svg'),
        separators: buttons.slice(1).every((b) => getComputedStyle(b).borderInlineStartWidth === '1px'),
        minButton: Math.min(...buttons.map((b) => b.getBoundingClientRect().width)),
        padding: buttons.length ? getComputedStyle(buttons[0]).paddingLeft : '',
        wide: first && container ? Math.round(first.getBoundingClientRect().width) >= Math.round(container.width) - 1 : null,
        dbg: first ? `group ${first.getBoundingClientRect().width} in ${container?.width}; buttons ${buttons.map((b) => b.getBoundingClientRect().width).join('/')}; display ${css?.display} width ${css?.width}` : '',
        groupLeft: first ? left(first) : null,
        labelLeft: first ? left(first.parentElement.querySelector('.bc-piece-edit--segments-label')) : null,
      };
    });
    if (process.env.BC_SHOTS) await shot(tab, `piece-edit-${label}`);
    if (process.env.BC_DEBUG) console.log(form.dbg);
    expect(`${label}: on « Modifier la pièce » every field starts at the same left edge (${form.lefts.join(', ')})`, { distinct: 1 }, { distinct: form.distinct.length });
    expect(`${label}: the segmented groups follow the mock-ups (42 high: 40 px segments in a 1 px outline, 20 corners, chosen pale blue 600 with a check)`, { groups: 2, height: 42, radius: '20px', outline: '1px solid', outlineColor: 'rgb(117, 120, 124)', chosenBackground: 'rgb(212, 226, 242)', chosenWeight: '600', check: true, separators: true }, form);
    if (mobile) expect(`${label}: the segmented groups take the full width of the form`, { wide: true }, form);
    else expect(`${label}: the segmented groups are as wide as their content, each button at least 120 wide with 20 px padding`, { wide: false, minOk: true, padding: '20px' }, { wide: form.wide, minOk: form.minButton >= 119.5, padding: form.padding });
    expect(`${label}: the segmented group starts at the left edge of its label`, { same: true }, { same: form.groupLeft === form.labelLeft });

    // Date fields: as wide as their content, not the form's column.
    const dates = await tab.run(() => {
      const page = [...document.querySelectorAll('.bc-piece-edit')].find((p) => !p.closest('.bc-pane-opening')) ?? document;
      const field = page.querySelector('.bc-button-field--box');
      const column = field?.closest('.bc-piece-edit--fields')?.getBoundingClientRect().width ?? 0;
      return { found: !!field, narrow: !!field && field.getBoundingClientRect().width < column * 0.7 };
    });
    expect(`${label}: the date field is as wide as its content`, { found: true, narrow: true }, dates);
    await back(tab);

    // 4. The cylinder icon: white, in the list, on the sheet and in the type select.
    const icon = (tab, scope) =>
      tab.run((scope) => {
        const root = scope === 'list'
          ? [...document.querySelectorAll('a, li, button, div')].filter((e) => e.textContent.includes('AL80 probe') && !e.closest('.bc-piece-page, .bc-piece-edit, .bc-pane-opening') && e.querySelector('.bc-cylinder-icon')).pop()
          : [...document.querySelectorAll(scope)].find((e) => !e.closest('.bc-pane-opening'));
        const svg = root?.querySelector('.bc-cylinder-icon');
        const body = svg?.querySelector('.bc-cylinder-icon--body');
        const css = body ? getComputedStyle(body) : null;
        return { found: !!svg, white: css?.fill === 'rgb(255, 255, 255)', outlined: !!css && css.stroke !== 'none' && css.stroke !== '', height: svg ? Math.round(svg.getBoundingClientRect().height) : 0 };
      }, scope);
    await open(tab, `/profile/gear/${ids.cylinder}`);
    await wait(tab, () => !!document.querySelector('.bc-piece-page--image'));
    await sleep(300);
    expect(`${label}: the cylinder's sheet shows the white cylinder icon (72 high)`, { found: true, white: true, outlined: true, height: 72 }, await icon(tab, '.bc-piece-page--image'));
    if (process.env.BC_SHOTS) await shot(tab, `piece-cylinder-${label}`);
    if (!mobile) {
      expect(`${label}: the equipment list shows the cylinder piece with the white icon`, { found: true, white: true }, await icon(tab, 'list'));
    }
    await back(tab);
    await open(tab, `/profile/gear/${ids.cylinder}/edit`);
    await wait(tab, () => !!document.querySelector('.bc-piece-edit'));
    await sleep(500);
    expect(`${label}: the « Type de pièce » select shows the white cylinder icon (24 high)`, { found: true, white: true, height: 24 }, await icon(tab, '.bc-piece-edit .bc-select-field--lead'));
    await back(tab);

    // 4. Years of service on a retired piece (task 2026-12-02-479): between the « Retiré le » title and the reason,
    // only with a purchase date and at least a month of service.
    // The card of the piece named `name` (any piece when none): on the desktop the piece opened before stays in the DOM beside it.
    const retiredBox = (tab, name = '') =>
      tab.run(async (name) => {
        const { formatDate } = await import('/src/lib/format.js');
        const page = [...document.querySelectorAll('.bc-piece-page--retired')].find((e) => !e.closest('.bc-pane-opening') && (e.closest('.bc-piece-page')?.querySelector('.bc-piece-page--name')?.textContent.trim() ?? '').includes(name))?.parentElement;
        const service = page?.querySelector('.bc-piece-page--service');
        const card = page?.closest('.bc-piece-page--retired-card');
        const next = page?.querySelector('.bc-piece-page--retired')?.nextElementSibling;
        return {
          service: service?.textContent.replace(/[\u00a0\u202f]/g, ' ').trim() ?? '',
          bold: service?.querySelector('b')?.textContent.replace(/[\u00a0\u202f]/g, ' ') ?? '',
          afterTitle: !service || next === service,
          beforeReason: !service || service.nextElementSibling?.classList.contains('bc-piece-page--retired-line'),
          date: formatDate('2016-06-04'),
          card: !!card && getComputedStyle(card).backgroundColor !== 'rgba(0, 0, 0, 0)' && parseFloat(getComputedStyle(card).borderTopLeftRadius) === 20,
          icon: !!card?.querySelector('.bc-piece-page--retired-icon'),
          buttons: [...(card?.querySelectorAll('.bc-piece-page--retired-buttons button') ?? [])].map((b) => b.textContent.trim()).join(' | '),
          reason: card?.querySelector('.bc-piece-page--retired-line')?.textContent.trim() ?? '',
        };
      }, name);
    const bought = (await retiredBox(tab)).date;
    // The grey card of the mock-ups, its archive icon and its two buttons (task 479).
    const box = { card: true, icon: true, buttons: 'Remettre en service | Exporter l’historique' };
    const names = { retiredOld: 'Retired old probe', retiredUndated: 'Retired undated probe', retiredRecent: 'Retired recent probe' };
    for (const [key, want] of /** @type {const} */ ([
      ['retiredOld', { service: `7 ans et 9 mois de service, depuis l’achat le ${bought}`, bold: '7 ans et 9 mois de service', afterTitle: true, beforeReason: true, date: bought, ...box, reason: 'Vendu. Plus de rappels pour cette pièce.' }],
      ['retiredUndated', { service: '', bold: '', afterTitle: true, beforeReason: true, date: bought, ...box, reason: 'Plus de rappels pour cette pièce.' }],
      ['retiredRecent', { service: '', bold: '', afterTitle: true, beforeReason: true, date: bought, ...box, reason: 'Plus de rappels pour cette pièce.' }],
    ])) {
      await open(tab, `/profile/gear/${ids[key]}`);
      const name = names[key];
      await wait(tab, (name) => [...document.querySelectorAll('.bc-piece-page--retired')].some((e) => !e.closest('.bc-pane-opening') && (e.closest('.bc-piece-page')?.querySelector('.bc-piece-page--name')?.textContent.trim() ?? '').includes(name)), name);
      await sleep(300);
      expect(`${label}: a retired piece (${key}) shows the grey card (archive icon, two buttons) and its years of service between the title and the reason, only with a purchase date and a month of service`, want, await retiredBox(tab, name));
      if (process.env.BC_SHOTS && key === 'retiredOld') await shot(tab, `piece-retired-${label}`);
      await back(tab);
    }
    tab.ws.close();
  }
}
