// SPDX-License-Identifier: GPL-2.0
// The interface language applies at once, without a restart (30 November 2026), run by tests/e2e/navigation.mjs
// (`--live-language-only`). On a phone (390x844) and a tablet (1280x800): the logbook is shown, the language is picked
// as Réglages does (setAppSetting), then the page on screen, the page under it and a page opened afterwards are read:
// their texts are in the new language, the dates follow the new locale, the page stack is sound, nothing reloaded.
// Then a language arriving from another device (applyIncomingSettings) applies the same way.

/** @param {object} h the harness of navigation.mjs, with openPlusTab */
export async function liveLanguageFlows(h) {
  const { openPlusTab, sleep, expect, readStack } = h;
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
    await sleep(600);
    await h.atRest(tab);
  };
  const setLanguage = (tab, value) => tab.run(async (v) => (await import('/src/lib/settings.svelte.js')).setAppSetting('language', v), value);
  /** The texts of the page on screen (its navbar titles and the whole page's text). */
  const current = (tab) =>
    tab.run(() => {
      const pages = [...document.querySelectorAll('.page-current')].filter((p) => !p.closest('.bc-pane-opening'));
      return pages.map((p) => p.textContent.replace(/\s+/g, ' ')).join(' | ');
    });
  /** A key's text in a language, read from the app's own catalogs. */
  const text = (tab, key, lang) =>
    tab.run(
      async ([key, lang]) => {
        const json = (await import(/* @vite-ignore */ `/src/i18n/${lang}.json`)).default;
        return key.split('.').reduce((o, k) => o?.[k], json);
      },
      [key, lang],
    );

  for (const [label, width, height, mobile] of [
    ['phone', 390, 844, true],
    ['tablet', 1280, 800, false],
  ]) {
    console.log(`Live language, ${label} ${width}x${height}`);
    const tab = await openPlusTab(width, height, mobile, false, false, { theme: 'md' });
    await waitFor(tab, () => document.querySelectorAll('.bc-dive-row').length > 0);
    await setLanguage(tab, 'fr');
    await sleep(500);
    // A marker on the window: a reload would lose it.
    await tab.run(() => (window.__bcNoReload = true));

    const [frSettings, enSettings, frLogbook, enLogbook, enOk] = await Promise.all([
      text(tab, 'settings.title', 'fr'),
      text(tab, 'settings.title', 'en'),
      text(tab, 'logbook.title', 'fr'),
      text(tab, 'logbook.title', 'en'),
      text(tab, 'dialog.ok', 'en'),
    ]);
    const firstRow = () => tab.run(() => document.querySelector('.bc-dive-row')?.textContent.replace(/\s+/g, ' ').trim() ?? '');

    // Réglages, then the language picked there.
    await tab.run(() => import('/src/lib/navigation.svelte.js').then((n) => n.openSettings()));
    await waitFor(tab, (t) => [...document.querySelectorAll('.page-current, .bc-settings')].some((p) => p.textContent.includes(t)), frSettings);
    // A tablet shows Réglages as the master column (page-master, beside the open subpage), so the page is looked up by class.
    expect(`${label}: Réglages in French first`, { fr: true }, { fr: await tab.run((t) => [...document.querySelectorAll('.page-current, .bc-settings')].some((p) => p.textContent.includes(t)), frSettings) });
    await setLanguage(tab, 'en');
    const changed = await waitFor(tab, (t) => [...document.querySelectorAll('.page-current, .bc-settings')].some((p) => p.textContent.includes(t)), enSettings);
    expect(`${label}: the page on screen is drawn again in English`, { changed: true }, { changed });
    const state = await tab.run(() => ({
      lang: document.documentElement.lang,
      ok: /** @type {any} */ (document.querySelector('.view'))?.f7View?.app?.params?.dialog?.buttonOk ?? null,
      kept: !!(/** @type {any} */ (window).__bcNoReload),
    }));
    expect(`${label}: <html lang>, Framework7's dialog button, no reload`, { lang: 'en', ok: enOk, kept: true }, state);

    // Back to the logbook: the page under it was drawn again too.
    await back(tab);
    await waitFor(tab, () => document.querySelectorAll('.bc-dive-row').length > 0);
    const stack = await tab.run(readStack);
    expect(`${label}: one current page after going back`, { current: 1 }, { current: stack.pages.filter((p) => p.cls.includes('page-current')).length });
    // The whole window: on a tablet the section's name is in the sidebar, beside the page.
    const logbookText = await tab.run(() => document.body.innerText);
    expect(`${label}: the logbook under Réglages is in English`, { en: true, fr: false }, { en: logbookText.includes(enLogbook), fr: frLogbook !== enLogbook && logbookText.includes(frLogbook) });

    // fr-CA: the locale changes (times « 10 h 30 »): the dive rows follow it.
    await setLanguage(tab, 'fr-CA');
    await waitFor(tab, (t) => document.documentElement.lang === t, 'fr-CA');
    await sleep(300);
    const rowCa = await firstRow();
    const locale = await tab.run(async () => (await import('/src/lib/i18n.js')).currentLocale());
    expect(`${label}: fr-CA formats the dates and times`, { locale: 'fr-CA', hour: true }, { locale, hour: /\d h \d\d/.test(rowCa) });

    // A page opened afterwards: in the language.
    await setLanguage(tab, 'en');
    await waitFor(tab, () => document.documentElement.lang === 'en');
    const dive = await tab.run(async () => (await import('/src/lib/logbook.svelte.js')).logbook.dives[0].id);
    await tab.run((id) => import('/src/lib/navigation.svelte.js').then((n) => n.openOver(`/dives/${id}`)), dive);
    await sleep(900);
    const [frInfo, enInfo] = await Promise.all([text(tab, 'desktop.tab.equipment', 'fr'), text(tab, 'desktop.tab.equipment', 'en')]);
    const diveText = await current(tab);
    if (typeof enInfo === 'string' && typeof frInfo === 'string' && enInfo !== frInfo) {
      expect(`${label}: a dive opened afterwards is in English`, { en: true }, { en: diveText.includes(enInfo) && !diveText.includes(frInfo) });
    }
    await back(tab);

    // From another device: the account's settings bring French back.
    await tab.run(async () => {
      await import('/src/lib/settings-account.js');
      const { applyIncomingSettings } = await import('/src/lib/settings.svelte.js');
      await applyIncomingSettings({ 'app.language': { at: new Date().toISOString(), present: true, value: 'fr' } });
    });
    const incoming = await waitFor(tab, (t) => [...document.querySelectorAll('.page-current')].some((p) => p.textContent.includes(t)), frLogbook);
    expect(`${label}: a language from another device applies at once`, { applied: true, lang: 'fr', kept: true }, {
      applied: incoming,
      lang: await tab.run(() => document.documentElement.lang),
      kept: await tab.run(() => !!(/** @type {any} */ (window).__bcNoReload)),
    });
    await setLanguage(tab, 'system');
    tab.ws.close();
  }
}
