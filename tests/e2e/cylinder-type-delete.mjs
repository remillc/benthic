// SPDX-License-Identifier: GPL-2.0
// Deleting cylinder types on the desktop (30 November 2026), run by tests/e2e/navigation.mjs (`--cylinder-type-delete-only`).
// Réglages › Équipement › Types de bouteilles at 1400x900 with the sample logbook: an added type no dive uses goes without a
// question; « Oxygen » (one dive, the cylinder leaves it) and « AL80 » (39 dives, the cylinder stays, without a type) ask first,
// in a dialog drawn over the type's dialog (no Framework7 dialog under it); Réglages stays open (the logbook's list read again
// must not replace it with a dive); no new error report opens; the type a cylinder keeps (« Type inconnu ») has no « Supprimer ce
// type » and the core refuses it by itself; the core keeps running and a save and a sync afterwards succeed.

/**
 * @param {object} h the harness of navigation.mjs, with `core` (the core's helper)
 */
export async function cylinderTypeDeleteFlows(h) {
  const { openTab, closeOtherTabs, sleep, expect, core } = h;
  console.log('Desktop, 1400x900: deleting cylinder types (an unused one, with dives, the unknown type), the core stays up');
  const tab = await openTab(1400, 900, false, false, true, { theme: 'md' });
  await closeOtherTabs?.(tab.targetId);
  await tab.send('Page.bringToFront');
  await tab.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  /** @param {(arg?: any) => boolean} check @param {any} [arg] */
  const waitFor = async (check, arg) => {
    for (let i = 0; i < 100; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  await waitFor(() => !!document.querySelector('.views > .view.tab-active')?.f7View && !!document.querySelector('.bc-desktop-logbook--table'));
  await tab.run(() => { document.querySelector('.views > .view.tab-active').f7View.router.navigate('/settings/'); return 1; });
  await waitFor(() => !!document.querySelector('.bc-desktop-settings--category[data-category="equipment"]'));
  await tab.run(() => { /** @type {HTMLElement} */ (document.querySelector('.bc-desktop-settings--category[data-category="equipment"]')).click(); return 1; });
  await waitFor(() => document.querySelectorAll('.bc-desktop-cylinder-types--row').length > 0);
  await sleep(300);
  // What goes wrong is read from the page: every error it logs or throws, and a sheet left open (error reports had one
  // until task 2026-12-06-528; they are now sent with no screen).
  await tab.run(() => {
    const w = /** @type {any} */ (window);
    w.__deleteErrors = [];
    const logged = console.error;
    console.error = (...a) => { w.__deleteErrors.push(a.map((x) => x?.stack || x?.message || String(x)).join(' ')); logged(...a); };
    window.addEventListener('error', (e) => w.__deleteErrors.push(`${e.message}`));
    window.addEventListener('unhandledrejection', (e) => w.__deleteErrors.push(`${e.reason?.message ?? e.reason}`));
    return 1;
  });
  const reportAtStart = await tab.run(() => !!document.querySelector('.sheet-modal.modal-in'));
  const state = () => tab.run(() => ({
    route: document.querySelector('.views > .view.tab-active')?.f7View?.router.currentRoute.url ?? '',
    rows: [...document.querySelectorAll('.bc-desktop-cylinder-types--row')].map((r) => r.textContent?.trim() ?? ''),
    dialogs: document.querySelectorAll('.bc-desktop-cylinder-type').length,
    confirms: document.querySelectorAll('.bc-desktop-cylinder-type--confirm').length,
    reportOpen: !!document.querySelector('.sheet-modal.modal-in'),
    errors: /** @type {any} */ (window).__deleteErrors.filter((/** @type {string} */ e) => !/start-up choice/.test(e)),
  }));
  /** @param {string} start the beginning of the row's text */
  const openRow = async (start) => {
    await tab.run((s) => { /** @type {HTMLElement} */ ([...document.querySelectorAll('.bc-desktop-cylinder-types--row')].find((r) => (r.textContent ?? '').trim().startsWith(s))).click(); return 1; }, start);
    await waitFor(() => !!document.querySelector('.bc-desktop-cylinder-type input'));
    await sleep(500);
  };
  const closed = () => waitFor(() => !document.querySelector('.bc-desktop-cylinder-type'));

  // An added type no dive uses: deleted without a question.
  await tab.run(() => { /** @type {HTMLElement} */ (document.querySelector('.bc-desktop-cylinder-types--add-button')).click(); return 1; });
  await waitFor(() => !!document.querySelector('.bc-desktop-cylinder-type input'));
  await tab.run(() => {
    const inputs = [...document.querySelectorAll('.bc-desktop-cylinder-type input')];
    for (const [input, value] of [[inputs[0], 'Zz test'], [inputs[1], '10'], [inputs[2], '200']]) {
      /** @type {HTMLInputElement} */ (input).value = String(value);
      /** @type {HTMLInputElement} */ (input).dispatchEvent(new Event('input', { bubbles: true }));
    }
    return 1;
  });
  await sleep(300);
  await tab.run(() => { /** @type {HTMLElement} */ ([...document.querySelectorAll('.bc-desktop-cylinder-type button')].find((b) => /Enregistrer/.test(b.textContent ?? ''))).click(); return 1; });
  await closed();
  await waitFor(() => [...document.querySelectorAll('.bc-desktop-cylinder-types--row')].some((r) => (r.textContent ?? '').startsWith('Zz test')));
  await openRow('Zz test');
  await tab.run(() => { /** @type {HTMLElement} */ (document.querySelector('.bc-desktop-cylinder-type--delete')).click(); return 1; });
  await closed();
  await waitFor(() => ![...document.querySelectorAll('.bc-desktop-cylinder-types--row')].some((r) => (r.textContent ?? '').startsWith('Zz test')));
  let now = await state();
  expect('an unused added type is deleted with no question, Réglages stays', { gone: true, route: '/settings/', reportUnchanged: true, errors: '' }, { gone: !now.rows.some((r) => r.startsWith('Zz test')), route: now.route, reportUnchanged: now.reportOpen === reportAtStart, errors: now.errors.join(' | ') });

  /**
   * A type the dives use: the confirmation is over the type's dialog, then the type is gone from the list and Réglages stays.
   * @param {string} name
   * @param {RegExp} sentence
   */
  const deleteUsed = async (name, sentence) => {
    await openRow(name);
    await tab.run(() => { /** @type {HTMLElement} */ (document.querySelector('.bc-desktop-cylinder-type--delete')).click(); return 1; });
    await waitFor(() => !!document.querySelector('.bc-desktop-cylinder-type--confirm'));
    await sleep(300);
    const ask = await tab.run(() => {
      const confirm = /** @type {HTMLElement|null} */ (document.querySelector('.bc-desktop-cylinder-type--confirm'));
      const button = /** @type {HTMLElement|null} */ (document.querySelector('.bc-desktop-cylinder-type--confirm-delete'));
      const r = button?.getBoundingClientRect();
      const top = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
      return { text: confirm?.textContent ?? '', reachable: top === button || !!(button && top && button.contains(top)), f7: document.querySelectorAll('.dialog.modal-in').length };
    });
    expect(`${name}: the confirmation is a dialog over the type's dialog, its button reachable, no Framework7 dialog under it`, { reachable: true, f7: 0, sentence: true }, { reachable: ask.reachable, f7: ask.f7, sentence: sentence.test(ask.text) });
    await tab.run(() => { /** @type {HTMLElement} */ (document.querySelector('.bc-desktop-cylinder-type--confirm-delete')).click(); return 1; });
    await closed();
    await waitFor((n) => ![...document.querySelectorAll('.bc-desktop-cylinder-types--row')].some((r) => (r.textContent ?? '').startsWith(n)), name);
    await sleep(500);
    return state();
  };
  now = await deleteUsed('Oxygen', /1\s+plongée/);
  expect('Oxygen (one dive) deleted: gone from the list, Réglages open, no dialog left, no error', { gone: true, route: '/settings/', dialogs: 0, confirms: 0, reportUnchanged: true, errors: '' }, { gone: !now.rows.some((r) => r.startsWith('Oxygen')), route: now.route, dialogs: now.dialogs, confirms: now.confirms, reportUnchanged: now.reportOpen === reportAtStart, errors: now.errors.join(' | ') });
  now = await deleteUsed('AL80', /39\s+plongées/);
  expect('AL80 (39 dives, the cylinder stays) deleted: the unknown type holds them, Réglages open, no error', { gone: true, unknown: true, route: '/settings/', dialogs: 0, reportUnchanged: true, errors: '' }, { gone: !now.rows.some((r) => r.startsWith('AL80')), unknown: now.rows.some((r) => /^Type inconnu.*39\s+plongées/.test(r)), route: now.route, dialogs: now.dialogs, reportUnchanged: now.reportOpen === reportAtStart, errors: now.errors.join(' | ') });

  // The unknown type: no « Supprimer ce type ».
  await openRow('Type inconnu');
  const unknown = await tab.run(() => ({ dialog: !!document.querySelector('.bc-desktop-cylinder-type'), button: !!document.querySelector('.bc-desktop-cylinder-type--delete') }));
  expect('« Type inconnu » opens its dialog without « Supprimer ce type »', { dialog: true, button: false }, unknown);
  await tab.run(() => { /** @type {HTMLElement} */ ([...document.querySelectorAll('.bc-desktop-cylinder-type button')].find((b) => /Annuler/.test(b.textContent ?? ''))).click(); return 1; });
  await closed();

  // The core: still running, refuses the unknown type and an empty name cleanly, saves and syncs.
  const refusal = async (/** @type {string} */ name) => core('cylinderTypes', { action: 'delete', name }).then(() => 'accepted', (/** @type {any} */ e) => String(e?.message ?? e));
  expect('the core refuses the unknown type and an empty name with NOT_FOUND', { unknown: 'NOT_FOUND', empty: 'NOT_FOUND', ping: 'pong' }, { unknown: await refusal('unknown'), empty: await refusal(''), ping: await core('ping', {}) });
  const saved = await core('saveLocal', {}).then(() => 'saved', (/** @type {any} */ e) => String(e?.message ?? e));
  const synced = await core('sync', {}).then(() => 'synced', (/** @type {any} */ e) => String(e?.message ?? e));
  expect('after the deletions the core saves, syncs and keeps running', { saved: 'saved', synced: 'synced', ping: 'pong' }, { saved, synced, ping: await core('ping', {}) });
  now = await state();
  expect('at the end: no error logged, no error report, Réglages open', { errors: '', reportUnchanged: true, route: '/settings/' }, { errors: now.errors.join(' | '), reportUnchanged: now.reportOpen === reportAtStart, route: now.route });
  tab.ws.close();
}
