// SPDX-License-Identifier: GPL-2.0
// Every date field follows Settings > Langue et formats > the date format (task of 30 November 2026), run by
// tests/e2e/navigation.mjs (`--date-fields-only`). The format is set to yyyy-mm-dd, dd/mm/yyyy, then mm/dd/yyyy; on a phone
// (390x844), a tablet (1280x800) and the desktop (1440x900) the shown text of a sample of the date fields is read:
//  - the dive's date (the edit page on a phone, the Date et heure card on a tablet and the desktop);
//  - an empty date field shows the hint of the format (a certification);
//  - a date range of the filter shows its bounds in the format, whatever the format they were typed in.

/** What each format shows for a date and for an empty field (the hint is in French: the language of the test browser). */
const FORMATS = {
  iso: { day: (y, m, d) => `${y}-${m}-${d}`, hint: 'aaaa-mm-jj' },
  dmy: { day: (y, m, d) => `${d}/${m}/${y}`, hint: 'jj/mm/aaaa' },
  mdy: { day: (y, m, d) => `${m}/${d}/${y}`, hint: 'mm/jj/aaaa' },
};

/**
 * @param {object} h the harness of navigation.mjs, with openPlusTab
 */
export async function dateFieldsFlows(h) {
  const { openPlusTab, sleep, expect } = h;
  const setFormat = (tab, choice) => tab.run(async (c) => (await import('/src/lib/settings.svelte.js')).setAppSetting('dateFormat', c), choice);
  const waitFor = async (tab, check, arg) => {
    for (let i = 0; i < 60; i++) {
      if (await tab.run(check, arg).catch(() => false)) return true;
      await sleep(150);
    }
    return false;
  };
  // Back, then the views at rest: a page opened while the Back still ran was dropped by the router guard.
  const back = async (tab) => {
    await tab.run(() => window.dispatchEvent(new Event('bc:back')));
    await sleep(500);
    await h.atRest(tab);
  };
  /** The text of a field called `name` on the live page: a button field or a desktop pick field. */
  const fieldText = (tab, name) =>
    tab.run((name) => {
      const live = (s) => [...document.querySelectorAll(s)].filter((e) => !e.closest('.bc-pane-opening'));
      const box = live('.bc-button-field--box').find((b) => b.querySelector('.bc-button-field--label')?.textContent.trim() === name);
      if (box) return box.querySelector('.bc-button-field--value')?.textContent.trim() ?? null;
      const pick = live('.bc-desktop-pick-field').find((p) => p.querySelector('.bc-desktop-pick-field--label')?.textContent.trim() === name);
      return pick?.querySelector('.bc-desktop-pick-field--value')?.textContent.trim() ?? null;
    }, name);

  for (const [label, width, height, mobile, desktop] of [
    ['phone', 390, 844, true, false],
    ['tablet', 1280, 800, false, false],
    ['desktop', 1440, 900, false, true],
  ]) {
    console.log(`Date fields, ${label} ${width}x${height}`);
    const tab = await openPlusTab(width, height, mobile, false, desktop, { theme: 'md' });
    await waitFor(tab, () => document.querySelectorAll('.bc-desktop-logbook--row, .bc-dive-row').length > 0);
    // The first dive of the sample logbook, and its date.
    const dive = await tab.run(async () => {
      const { logbook } = await import('/src/lib/logbook.svelte.js');
      const d = logbook.dives[0];
      return { id: d.id, date: d.date.slice(0, 10) };
    });
    const [y, m, d] = dive.date.split('-');

    // The date of birth (13 December 2026): a year chosen in the calendar, then OK, changes the date; « Enregistrer » keeps it on
    // the device although no server answers here for the account's name.
    await tab.run(async () => {
      const p = await import('/src/lib/profile.svelte.js');
      await p.changeProfile((x) => x.saveInfo({ fullName: 'Sam Diver', dateOfBirth: '1980-05-17', emergency: { name: '', relation: '', phone: { country: 'CA', number: '' } }, bloodGroup: '' }));
      (await import('/src/lib/navigation.svelte.js')).openOver('/profile/info');
      return 1;
    });
    const tap = async (selector, start = '') => {
      const there = ({ selector, start }) => [...document.querySelectorAll(selector)].filter((e) => e.getBoundingClientRect().width > 0 && e.textContent.trim().startsWith(start)).pop();
      await waitFor(tab, `(a) => !!(${there})(a)`, { selector, start });
      await tab.run(`(a) => { (${there})(a)?.click(); return 1; }`, { selector, start });
      await sleep(400);
    };
    await tap('.bc-profile-info--edit-button');
    await tap('.bc-profile-info--birth .bc-button-field--box');
    await tap('.bc-date-picker--month-button', '1980');
    await tap('.bc-date-picker--year', '1979');
    await tap('.bc-date-picker .bc-md3-dialog--actions button:last-child');
    await tap('.bc-profile-info--save');
    await waitFor(tab, async () => (await import('/src/lib/profile.svelte.js')).diver.info.dateOfBirth !== '1980-05-17');
    expect(`${label}: the date of birth takes the year chosen and is saved`, { born: '1979-05-17', editing: false }, await tab.run(async () => ({ born: (await import('/src/lib/profile.svelte.js')).diver.info.dateOfBirth, editing: !!document.querySelector('.bc-profile-info--editing') })));
    await back(tab);

    for (const [choice, fmt] of Object.entries(FORMATS)) {
      await setFormat(tab, choice);

      // The dive's date: the Date et heure card of the dive detail (on a phone, one page of groups).
      await tab.run((id) => import('/src/lib/navigation.svelte.js').then((n) => n.openOver(`/dives/${id}`)), dive.id);
      await waitFor(tab, () => !!document.querySelector('[data-card="datetime"], [role="tab"][data-tab="info"]'));
      await tab.run(() => document.querySelector('[role="tab"][data-tab="info"]')?.click());
      await waitFor(tab, () => !!document.querySelector('[data-card="datetime"]'));
      await sleep(400);
      const dateLabel = await tab.run(async () => (await import('/src/lib/i18n.js')).t('desktopDetail.label.date'));
      const shown = await tab.run((name) => {
        const cards = [...document.querySelectorAll('[data-card="datetime"]')].filter((c) => !c.closest('.bc-pane-opening'));
        const pick = cards.flatMap((c) => [...c.querySelectorAll('.bc-desktop-pick-field')]).find((p) => p.querySelector('.bc-desktop-pick-field--label')?.textContent.trim() === name);
        return pick?.querySelector('.bc-desktop-pick-field--value')?.textContent.trim().replace(/^\S+\s/, '') ?? null;
      }, dateLabel);
      // The tablet and the desktop show the dive selected in the list: its date is any of the logbook's, in the chosen format.
      const all = await tab.run(async () => (await import('/src/lib/logbook.svelte.js')).logbook.dives.map((x) => x.date.slice(0, 10)));
      const known = all.map((iso) => fmt.day(...iso.split('-')));
      expect(`${label}, ${choice}: the dive's date field shows the date in the chosen format`, { text: true }, { text: known.includes(shown) });
      if (mobile) expect(`${label}, ${choice}: the phone shows the opened dive's date`, { text: fmt.day(y, m, d) }, { text: shown });
      await back(tab);

      // An empty date field: the hint of the format.
      await tab.run(() => import('/src/lib/navigation.svelte.js').then((n) => n.openOver('/profile/certs/new')));
      await waitFor(tab, () => !!document.querySelector('.page-current .bc-button-field--box'));
      await sleep(300);
      const certDate = await tab.run(async () => {
        const { t } = await import('/src/lib/i18n.js');
        const name = t('diverProfile.cert.date');
        const b = [...document.querySelectorAll('.page-current .bc-button-field--box')].find((e) => e.querySelector('.bc-button-field--label')?.textContent.trim() === name);
        return b?.querySelector('.bc-button-field--value')?.textContent.trim() ?? null;
      });
      expect(`${label}, ${choice}: an empty certification date shows the format as a hint`, { text: fmt.hint }, { text: certDate });
      await back(tab);

      // The filter's date range: a bound is kept as a date and shown in this format.
      const chip = await tab.run(async (iso) => {
        const filterModule = await import('/src/lib/filter.svelte.js');
        const { logbook } = await import('/src/lib/logbook.svelte.js');
        const c = filterModule.emptyCriteria();
        c.date.min = iso;
        await filterModule.applyFilter(c, logbook.prefs);
        const text = filterModule.valueText('date', filterModule.filter.applied, logbook.prefs);
        await filterModule.applyFilter(filterModule.emptyCriteria(), logbook.prefs);
        return text;
      }, `${y}-${m}-${d}`);
      expect(`${label}, ${choice}: the filter's date bound is shown in the chosen format`, { shown: true }, { shown: chip.includes(fmt.day(y, m, d)) });
    }

    // The equipment forms: a date field is as wide as its content, well under the form's width (a new piece, a maintenance note).
    await setFormat(tab, 'dmy');
    await tab.run(() => import('/src/lib/navigation.svelte.js').then((n) => n.openOver('/profile/gear/new')));
    await waitFor(tab, () => !!document.querySelector('.page-current .bc-piece-edit--tile'));
    await tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      [...document.querySelectorAll('.page-current .bc-piece-edit--tile')].find((e) => e.textContent.trim() === t('gear.pieceNew.tile.rebreather'))?.click();
    });
    await sleep(900);
    const widths = await tab.run(async () => {
      const { t } = await import('/src/lib/i18n.js');
      const page = document.querySelector('.page-current.bc-piece-edit');
      const form = page.querySelector('.page-content').getBoundingClientRect().width;
      const box = [...page.querySelectorAll('button.bc-button-field--box')].find((b) => b.querySelector('.bc-button-field--label')?.textContent.trim() === t('gear.pieceEdit.purchasedOn'));
      return { form, field: box ? box.getBoundingClientRect().width : 0 };
    });
    expect(`${label}: the purchase date field is narrower than the form, and not collapsed`, { narrow: true }, { narrow: widths.field >= 170 && widths.field < widths.form * (mobile ? 0.7 : 0.5) });
    await back(tab);
    await setFormat(tab, 'system');
    tab.ws.close();
  }
}
