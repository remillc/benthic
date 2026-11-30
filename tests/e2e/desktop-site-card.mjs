// SPDX-License-Identifier: GPL-2.0
// The desktop site card in the Sites map (task 2026-11-29-437), run by tests/e2e/navigation.mjs (`--site-card-only`).
// A row shows the read card (only the fields that have a value, the copy icon, « Itinéraire », ✕, « Modifier »); « Modifier »
// turns the same card into the form (every field, « Voir les plongées » and ⋮ at the top right of the map, the card never
// under them); a field is saved when it loses the focus, « Terminé » and the back arrow only change the mode; the ✕ closes
// the card and deselects the site; « Nouveau site » is the same card with « Annuler » and « Ajouter le site ». With
// BC_SHOTS=<folder>: a screenshot of each state.

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function desktopSiteCardFlows(h) {
  const { openTab, sleep, expect, tapText, shot } = h;
  console.log('Desktop, 1400x900: the site card in the Sites map');
  const tab = await openTab(1400, 900, false, false, true, { theme: 'md' });
  const waitFor = async (check, ...args) => {
    for (let i = 0; i < 100; i++) {
      if (await tab.run(check, ...args).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  await waitFor(() => !!document.querySelector('.bc-desktop-logbook--row'));
  await tapText(tab, '^\\s*Sites\\s*$', 'body');
  // Every query below looks in the visible Sites page only: a hidden DesktopSites can stay in the DOM while the router
  // keeps the previous page, and reading it gave a card 0 px wide, at random (30 November 2026).
  await tab.run(() => {
    window.__bcSites = () =>
      [...document.querySelectorAll('.page.bc-desktop-sites')].find((p) => p.offsetWidth > 0 && getComputedStyle(p).visibility !== 'hidden' && !p.closest('[aria-hidden="true"]')) ?? document;
    return true;
  });
  await waitFor(() => window.__bcSites() !== document && window.__bcSites().querySelectorAll('.bc-desktop-sites--row').length > 0);
  await sleep(1500);

  /** Clicks the row of a site by its name. */
  const pickRow = (name) =>
    tab.run((name) => {
      const row = [...__bcSites().querySelectorAll('.bc-desktop-sites--row')].find((r) => r.querySelector('.bc-desktop-sites--site')?.textContent.trim() === name);
      row?.click();
      return !!row;
    }, name);
  const card = () =>
    tab.run(() => {
      const c = __bcSites().querySelector('.bc-site-card');
      if (!c) return null;
      const box = (el) => {
        const r = el?.getBoundingClientRect();
        return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width } : null;
      };
      const tools = __bcSites().querySelector('.bc-site-card-tools');
      const map = __bcSites().querySelector('.bc-desktop-site-map')?.getBoundingClientRect();
      const cb = box(c);
      return {
        editing: c.classList.contains('bc-site-card--editing'),
        title: c.querySelector('.bc-site-card--title')?.textContent.trim(),
        line: c.querySelector('.bc-site-card--line')?.textContent.trim(),
        labels: [...c.querySelectorAll('dt, .bc-site-card--fields > label')].map((e) => e.textContent.trim()),
        directions: !!c.querySelector('.bc-site-card--directions'),
        copy: !!c.querySelector('.bc-site-card--copy'),
        close: !!c.querySelector('.bc-site-card--close'),
        back: !!c.querySelector('header .bc-site-card--icon:not(.bc-site-card--close)'),
        buttons: [...c.querySelectorAll('footer button')].map((e) => e.textContent.trim()),
        saved: c.querySelector('.bc-site-card--saved')?.textContent.trim() ?? '',
        width: Math.round(cb.width),
        bottomRight: !!map && Math.abs(map.right - cb.right - 24) < 6 && Math.abs(map.bottom - cb.bottom - 24) < 6,
        tools: !!tools,
        toolsClear: !tools || box(tools).bottom <= cb.top,
        selectedRow: __bcSites().querySelectorAll('.bc-desktop-sites--selected').length,
        inRightPane: !!__bcSites().querySelector('.bc-site-sheet-desk'),
      };
    });

  // --- Read ---
  expect('the Lake Coleridge row is there', true, await pickRow('Lake Coleridge'));
  await waitFor(() => (__bcSites().querySelector('.bc-site-card .bc-site-card--facts')?.getBoundingClientRect().width ?? 0) > 100);
  await sleep(300);
  let c = await card();
  expect('read: the card is at the bottom right of the map, about 500 px wide, the row selected, no sheet in the right pane', { editing: false, title: 'Lake Coleridge', width: 500, bottomRight: true, selectedRow: 1, inRightPane: false }, { editing: c.editing, title: c.title, width: c.width, bottomRight: c.bottomRight, selectedRow: c.selectedRow, inRightPane: c.inRightPane });
  expect('read: the stats line, « Itinéraire », ✕, the copy icon and « Modifier »', { line: true, directions: true, close: true, copy: true, buttons: 'Modifier', tools: true }, { line: /plongée/.test(c.line ?? ''), directions: c.directions, close: c.close, copy: c.copy, buttons: c.buttons.join('|'), tools: c.tools });
  expect('read: only the fields that have a value (Coordonnées, no Nom)', true, c.labels.includes('Coordonnées') && !c.labels.includes('Nom'));
  expect('read: « Voir les plongées » at the top right of the map like in edit mode, clear of the card, no ⋮', { dives: 'Voir les plongées', more: false, toolsClear: true }, await tab.run(() => ({ dives: __bcSites().querySelector('.bc-site-card-tools--dives')?.textContent.trim(), more: !!__bcSites().querySelector('.bc-site-card-tools--more'), toolsClear: __bcSites().querySelector('.bc-site-card-tools').getBoundingClientRect().bottom <= __bcSites().querySelector('.bc-site-card').getBoundingClientRect().top })));
  if (process.env.BC_SHOTS) await shot(tab, 'site-card-read');

  // --- Edit ---
  await tab.run(() => (__bcSites().querySelector('.bc-site-card footer button').click(), 1));
  await waitFor(() => !!__bcSites().querySelector('.bc-site-card--editing .bc-site-card--fields'));
  await sleep(700);
  c = await card();
  expect('edit: the same card with every field (the empty ones too), the note and « Terminé »', { editing: true, labels: 'Nom|Coordonnées|Pays|Région|Description|Notes', saved: 'Chaque champ est enregistré dès qu’on le quitte.', buttons: 'Terminé', back: true, close: false }, { editing: c.editing, labels: c.labels.join('|'), saved: c.saved, buttons: c.buttons.join('|'), back: c.back, close: c.close });
  expect('edit: « Voir les plongées » and ⋮ at the top right of the map, never under the card', { tools: true, toolsClear: true, bottomRight: true }, { tools: c.tools, toolsClear: c.toolsClear, bottomRight: c.bottomRight });
  expect('edit: the blue pin is on the map', true, await tab.run(() => !!__bcSites().querySelector('.bc-desktop-site-map--pin')));
  if (process.env.BC_SHOTS) await shot(tab, 'site-card-edit');

  // Blur saves: type in Description, leave the field; the logbook has it before « Terminé ».
  const note = `Entrée par la jetée ${Date.now() % 1000}`;
  await tab.run((note) => {
    const area = document.getElementById('bc-card-description');
    area.focus();
    area.value = note;
    area.dispatchEvent(new Event('input', { bubbles: true }));
    return 1;
  }, note);
  await sleep(200);
  await tab.run(() => (document.getElementById('bc-card-description').blur(), 1));
  await sleep(800);
  // Back to the list: the row is selected again from the table; the read card (after « Terminé ») shows the value.
  // The country's suggestions while typing.
  await tab.run(() => {
    const field = document.getElementById('bc-card-country');
    field.focus();
    field.value = 'Nouv';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    return 1;
  });
  await sleep(500);
  expect('Pays: a list of suggestions under the field while typing', true, await tab.run(() => __bcSites().querySelectorAll('.bc-site-field--list li').length > 0));
  if (process.env.BC_SHOTS) await shot(tab, 'site-card-edit-country');
  await tab.run(() => (document.getElementById('bc-card-country').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })), 1));
  await sleep(300);

  // ⋮ menu
  await tab.run(() => (__bcSites().querySelector('.bc-site-card-tools--more').click(), 1));
  await sleep(400);
  const menu = await tab.run(() => [...document.querySelectorAll('.bc-context-menu [role="menuitem"]')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  expect('the ⋮ menu: copy, export, delete', 'Copier les coordonnées|Exporter le site (.gpx)|Supprimer le site…', menu.join('|'));
  if (process.env.BC_SHOTS) await shot(tab, 'site-card-menu');
  await tab.run(() => (document.querySelector('.bc-context-menu--scrim')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), document.querySelector('.bc-context-menu--scrim')?.click(), 1));
  await sleep(300);

  // « Terminé »: the read card, which shows the saved description (nothing was saved by « Terminé »).
  await tab.run(() => ([...__bcSites().querySelectorAll('.bc-site-card footer button')].find((b) => /Terminé/.test(b.textContent))?.click(), 1));
  await sleep(900);
  c = await card();
  expect('« Terminé »: back to the read card, which shows the description saved when the field lost the focus', { editing: false, desc: true }, { editing: c?.editing, desc: await tab.run((n) => __bcSites().querySelector('.bc-site-card')?.textContent.includes(n), note) });
  if (process.env.BC_SHOTS) await shot(tab, 'site-card-read-after');

  // The back arrow
  await tab.run(() => (__bcSites().querySelector('.bc-site-card footer button').click(), 1));
  await sleep(900);
  await tab.run(() => (__bcSites().querySelector('.bc-site-card header .bc-site-card--icon').click(), 1));
  await sleep(900);
  expect('the back arrow: only back to the read card', false, (await card())?.editing);

  // ✕ closes the card and deselects
  await tab.run(() => (__bcSites().querySelector('.bc-site-card--close').click(), 1));
  await sleep(500);
  expect('✕ closes the card and deselects the site', { card: false, selected: 0 }, await tab.run(() => ({ card: !!__bcSites().querySelector('.bc-site-card'), selected: __bcSites().querySelectorAll('.bc-desktop-sites--selected').length })));

  // --- New site ---
  await tab.run(() => (__bcSites().querySelector('.bc-desktop-sites--new').click(), 1));
  await waitFor(() => !!__bcSites().querySelector('.bc-site-form--card') && document.activeElement?.id === 'bc-new-name');
  await sleep(600);
  const form = await tab.run(() => {
    const f = __bcSites().querySelector('.bc-site-form--card');
    return {
      title: f?.querySelector('.bc-site-form--title')?.textContent.trim(),
      close: !!f?.querySelector('.bc-site-form--close'),
      labels: [...(f?.querySelectorAll('.bc-site-form--fields > label') ?? [])].map((e) => e.textContent.trim()).join('|'),
      buttons: [...(f?.querySelectorAll('.bc-site-form--actions button') ?? [])].map((e) => e.textContent.trim()).join('|'),
      focused: document.activeElement?.id === 'bc-new-name',
      rightPane: !!__bcSites().querySelector('.bc-site-form:not(.bc-site-form--card)'),
    };
  });
  expect('new site: the same card, « Nouveau site » with ✕, every field, Annuler and Ajouter le site, Nom focused', { title: 'Nouveau site', close: true, labels: 'Nom|Coordonnées|Pays|Région|Description|Notes', buttons: 'Annuler|Ajouter le site', focused: true, rightPane: false }, form);
  if (process.env.BC_SHOTS) await shot(tab, 'site-card-new');
  await tab.run(() => (__bcSites().querySelector('.bc-site-form--close').click(), 1));
  await sleep(400);
  expect('new site: ✕ closes the card', false, await tab.run(() => !!__bcSites().querySelector('.bc-site-form--card')));
}
