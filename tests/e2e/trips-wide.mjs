// SPDX-License-Identifier: GPL-2.0
// « Voyages » on a wide desktop window (task 2026-12-13-592), run by tests/e2e/navigation.mjs (`--trips-wide-only`): the list
// beside the trip, the most recent one at first; the keyboard; another trip chosen; resizing keeps the trip and the edit in
// progress; another trip chosen while the form has changes asks first.

/** @param {object} h the harness of navigation.mjs, with openPlusTab */
export async function tripsWideFlows(h) {
  const { openPlusTab, sleep, expect } = h;
  console.log('Trips, wide desktop 1920x900');
  const tab = await openPlusTab(1920, 900, false, false, true, { theme: 'md' });
  const waitFor = async (check, arg) => {
    for (let i = 0; i < 80; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  const size = async (width) => {
    await tab.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(500);
  };
  const key = async (name) => {
    const code = { ArrowDown: 40, Enter: 13 }[name];
    await tab.send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: code, ...(name === 'Enter' ? { text: '\r' } : {}) });
    await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code });
  };
  /** What the current page shows. */
  const state = async () => {
    await h.atRest(tab);
    return tab.run(() => {
      const page = document.querySelector('.views > .view.tab-active .page-current');
      const list = page.querySelector('.bc-trips--pane');
      const keys = list ? [...list.querySelectorAll('[data-trip]')].map((a) => a.dataset.trip) : [];
      const form = page.querySelector('.bc-trip-edit--wide');
      return {
        list: !!list,
        ringed: keys.indexOf(list?.querySelector('[aria-current="true"]')?.dataset.trip ?? ''),
        focused: keys.indexOf(/** @type {HTMLElement} */ (document.activeElement)?.dataset?.trip ?? ''),
        trip: !!page.querySelector('.bc-trip--cover'),
        back: !!page.querySelector('.bc-trip--buttons .back'),
        form: !!form,
        place: form?.querySelector('input')?.value ?? null,
        asking: !!document.querySelector('.bc-leave-guard--dialog'),
      };
    });
  };
  const at = (o) => ({ list: true, ringed: 0, focused: -1, trip: true, back: false, form: false, place: null, asking: false, ...o });
  const click = async (selector, n = 0) => {
    await tab.run((s, i) => [...document.querySelectorAll(`.views > .view.tab-active .page-current ${s}`)][i].click(), selector, n);
    await sleep(700);
  };
  const answer = async (n) => {
    await tab.run((i) => [...document.querySelectorAll('.bc-leave-guard--dialog button')][i].click(), n);
    await sleep(900);
  };
  const answers = () => tab.run(() => [...document.querySelectorAll('.bc-leave-guard--dialog button')].map((b) => b.textContent.trim()));
  const type = async (text) => {
    await tab.run((v) => {
      const input = document.querySelector('.views > .view.tab-active .page-current .bc-trip-edit--wide input');
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, text);
    await sleep(200);
  };

  // The sample logbook has one trip: two more, newer, of two dives each.
  await waitFor(() => document.querySelectorAll('.bc-desktop-logbook--row').length > 0);
  await tab.run(async () => {
    const { logbook, tripChange } = await import('/src/lib/logbook.svelte.js');
    for (const start of [0, 2]) await tripChange({ action: 'create', diveIds: logbook.dives.filter((d) => !d.trip || start === 0).slice(0, 2).map((d) => d.id) });
  });
  await tab.run(async () => (await import('/src/lib/navigation.svelte.js')).chooseSection('profile'));
  await waitFor(() => !!document.querySelector('.bc-profile-nav--row'));
  await h.atRest(tab);
  await tab.run(() => [...document.querySelectorAll('.bc-profile-nav--row')].find((r) => /Voyages|Trips/.test(r.textContent)).click());
  await waitFor(() => !!document.querySelector('.page-current .bc-trips--pane') && !!document.querySelector('.page-current .bc-trip--cover'));
  expect('the list and the most recent trip, no Back', at({}), await state());
  expect('the list is 400 px wide', 400, await tab.run(() => document.querySelector('.page-current .bc-trips--pane').getBoundingClientRect().width));

  await tab.run(() => document.querySelector('.page-current .bc-trips--pane [data-trip]').focus());
  await key('ArrowDown');
  expect('the arrow moves in the list, the trip stays', at({ focused: 1 }), await state());
  await key('Enter');
  await sleep(900);
  expect('Enter opens the trip on the right, the focus stays on its card', at({ ringed: 1, focused: 1 }), await state());

  await size(1300);
  expect('narrower: the trip alone, with Back', at({ list: false, ringed: -1, back: true }), { ...(await state()), focused: -1 });
  await size(1920);
  expect('wide again: the same trip beside the list', at({ ringed: 1 }), { ...(await state()), focused: -1 });

  await click('.bc-trip--pill');
  let s = await state();
  expect('« Modifier »: the form beside the list', at({ ringed: 1, trip: false, form: true }), { ...s, place: null, focused: -1 });
  await type('Essai');
  await size(1300);
  expect('narrower: the form alone, the edit kept', at({ list: false, ringed: -1, trip: false, form: true, place: 'Essai' }), { ...(await state()), focused: -1 });
  await size(1920);
  expect('wide again: the edit kept', at({ ringed: 1, trip: false, form: true, place: 'Essai' }), { ...(await state()), focused: -1 });
  await click('.bc-trips--pane [data-trip]', 2);
  expect('another trip chosen: asks first', at({ ringed: 1, trip: false, form: true, place: 'Essai', asking: true }), { ...(await state()), focused: -1 });
  const labels = await answers();
  const stay = labels.findIndex((l) => /^(Rester|Stay)/i.test(l));
  const discard = labels.findIndex((l) => /^(Quitter|Leave|Discard)/i.test(l));
  expect('the dialog has both answers', true, stay >= 0 && discard >= 0 && stay !== discard);
  await answer(stay);
  expect('stay: the form and its edit', at({ ringed: 1, trip: false, form: true, place: 'Essai' }), { ...(await state()), focused: -1 });
  await click('.bc-trips--pane [data-trip]', 2);
  await answer(discard);
  expect('discard: the trip chosen opens', at({ ringed: 2 }), { ...(await state()), focused: -1 });

  // The form opened from the list's own page (the most recent trip), then another trip.
  await tab.run(() => [...document.querySelectorAll('.page-current .bc-profile-nav--row')].find((r) => /Voyages|Trips/.test(r.textContent)).click());
  await sleep(900);
  expect('« Voyages » again: the most recent trip', at({}), { ...(await state()), focused: -1 });
  await click('.bc-trip--pill');
  await click('.bc-trips--pane [data-trip]', 1);
  await sleep(900);
  expect('nothing changed: the other trip opens without asking', at({ ringed: 1 }), { ...(await state()), focused: -1 });
  await click('.bc-trip--pill');
  await click('.bc-trip-edit--pane-close');
  await tab.run(() => document.querySelector('.views > .view.tab-active > .page-current .navbar .bc-trip-edit--pane-close')?.click());
  await sleep(700);
  expect('✕ brings the trip back', at({ ringed: 1 }), { ...(await state()), focused: -1 });
  await tab.close?.();
}
