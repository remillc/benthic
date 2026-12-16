// SPDX-License-Identifier: GPL-2.0
// « Nouveau site » and the world map (to-do #202), run by tests/e2e/navigation.mjs (`--new-site-only`). On a phone, a
// tablet and the desktop (the card of the Sites map), with a Benthic+ account and a stand-in of the server's world map
// (lib/shared-sites.svelte.js, useSharedSitesApi): the world map's sites around the position are on the map; typing in
// « Nom » lists the logbook's and the world map's sites, nearest first, each with its source and distance; choosing the
// logbook's site with the arrows and Entrée offers « Utiliser ce site »; selecting a world map's dot adds that site to the
// logbook and uses it (the site made is deleted afterwards, so the next blocks find the sample logbook). Without
// Benthic+, no world map's site on the map nor in the list. With BC_SHOTS=<folder>: a screenshot of each state.

/** Where the new site starts: off Les Escoumins (Québec), a site of the sample logbook. */
const AT = { lat: 48.333, lon: -69.42 };
/** The stand-in world map: two sites whose names hold « escou », one at each side of the logbook's « Les Escoumins ». */
const WORLD = [
  { id: '9001', name: 'Mur des Escoumins', lat: 48.3345, lon: -69.4185 },
  { id: '9002', name: 'Baie des Escoumins', lat: 48.37, lon: -69.37 },
  { id: '9003', name: 'Rocher du Large', lat: 48.3, lon: -69.47 },
];
/** The suggestions expected for « escou », nearest first. */
const ORDER = 'Mur des Escoumins|Les Escoumins|Baie des Escoumins';
const SOURCES = 'Carte mondiale|Dans votre carnet|Carte mondiale';

/** Runs in the page: the stand-in of the server's world map. @param {typeof WORLD} world */
function installWorld(world) {
  const rad = (d) => (d * Math.PI) / 180;
  const metres = (a, b) => {
    const x = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(x));
  };
  const full = (s, extra = {}) => ({ ...s, country: 'Canada', region: 'Québec', waterType: 'salt', closed: false, dives: 12, fewDives: false, ...extra });
  const api = {
    async nearby(_token, { lat, lon, radiusM = 5000, limit = 30, q }) {
      return world
        .map((s) => full(s, { distanceM: metres({ lat, lon }, s) }))
        .filter((s) => s.distanceM <= radiusM && (!q || s.name.toLowerCase().includes(q.toLowerCase())))
        .sort((a, b) => a.distanceM - b.distanceM)
        .slice(0, limit);
    },
    async wholeMap() {
      return { version: 'e2e-1', sites: world.map((s) => full(s)) };
    },
    async link(_token, id) {
      const s = world.find((x) => x.id === id);
      return { baseSiteId: id, site: { name: s.name, lat: s.lat, lon: s.lon, country: 'Canada', region: 'Québec', waterType: 'salt' } };
    },
  };
  // Every other call of the server is refused, as when it cannot be reached.
  const fake = new Proxy(api, { get: (o, k) => (k in o ? o[k] : async () => { throw Object.assign(new Error('UNREACHABLE'), { code: 'UNREACHABLE' }); }) });
  window.__sharedSitesApi({ api: fake, sessionToken: async () => 'e2e-session' });
  return 1;
}

/**
 * Runs in the page: deletes the logbook's sites of that name (the ones the flows made) and their links to the stand-in world
 * map, so the next tab finds the sample logbook and the world map as at the start.
 * @param {string} name @param {string[]} ids the stand-in's site ids
 */
async function deleteSitesNamed(name, ids) {
  const { inventoryApi } = await import('/src/lib/inventory.svelte.js');
  const { sharedSites, loadLinks } = await import('/src/lib/shared-sites.svelte.js');
  await loadLinks();
  const links = Object.fromEntries(Object.entries(sharedSites.links).filter(([, base]) => !ids.includes(base)));
  sharedSites.links = links;
  await inventoryApi().commitFiles([['shared-sites/links.json', { format: 1, links }]]).catch(() => {});
  const { siteChange } = await import('/src/lib/sites.svelte.js');
  const { cachedSites } = await import('/src/lib/core-cache.js');
  const sites = /** @type {{ uuid: number, name: string }[]} */ (await cachedSites());
  let n = 0;
  for (const s of sites.filter((x) => x.name === name)) {
    await siteChange({ action: 'deleteSite', uuid: s.uuid });
    n++;
  }
  return n;
}

/**
 * @param {object} h the harness of navigation.mjs
 */
export async function newSiteWorldMapFlows(h) {
  const { openTab, openPlusTab, sleep, expect, tapText, shot } = h;
  /** Waits for `check` (run in the page) to be true, at most 10 s. */
  const until = async (tab, check, ...args) => {
    for (let i = 0; i < 100; i++) {
      if (await tab.run(check, ...args).catch(() => false)) return true;
      await sleep(100);
    }
    return false;
  };
  const go = (tab, p) => tab.run((p) => (document.querySelector('.views > .view.tab-active').f7View.router.navigate(p), 1), p);
  /** Types in a field as the diver does (the value, then the input event). */
  const type = (tab, selector, text) =>
    tab.run((selector, text) => {
      const f = document.querySelector(selector);
      f.focus();
      f.value = text;
      f.dispatchEvent(new Event('input', { bubbles: true }));
      return 1;
    }, selector, text);
  const key = (tab, selector, k) => tab.run((selector, k) => (document.querySelector(selector).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), 1), selector, k);
  const route = (tab) => tab.run(() => document.querySelector('.views > .view.tab-active').f7View.router.currentRoute.url);
  const cleanUp = async (tab) => tab.run(deleteSitesNamed, 'Mur des Escoumins', WORLD.map((w) => w.id)).catch(() => 0);

  // --- Phone and tablet: /sites/new ---
  for (const [label, width, height, mobile] of /** @type {const} */ ([['phone', 390, 844, true], ['tablet', 1280, 800, false]])) {
    console.log(`${label === 'phone' ? 'Phone, 390x844' : 'Tablet, 1280x800'}: « Nouveau site » and the world map`);
    const tab = await openPlusTab(width, height, mobile, false, false, { theme: 'md' });
    await tab.run(installWorld, WORLD);
    await tapText(tab, '^\\s*Sites\\s*$', 'body');
    await sleep(800);
    await go(tab, `/sites/new?lat=${Math.round(AT.lat * 1e6)}&lon=${Math.round(AT.lon * 1e6)}`);
    await until(tab, () => !!document.querySelector('.page-current.bc-site-edit .bc-site-map'));
    // The pin's surroundings (zoom 12): the nearest of the world map's sites at least; the others may be out of view.
    const dots = await until(tab, () => !!document.querySelector('.page-current.bc-site-edit .bc-site-map--base-site[data-base-id="9001"]'));
    await sleep(600);
    const map = await tab.run(() => ({
      dots: document.querySelectorAll('.page-current.bc-site-edit .bc-site-map--base-site').length > 0,
      yours: document.querySelectorAll('.page-current.bc-site-edit .bc-site-map--site-marker').length > 0,
      // As the mock-ups draw it (nouveau-site-plongee-android): « Chercher un lieu », the red crosshair, the diver's sites as blue pins.
      search: !!document.querySelector('.page-current.bc-site-edit .bc-map-place-search'),
      cross: !!document.querySelector('.page-current.bc-site-edit .bc-site-map--center-cross'),
      form: !!document.querySelector('.page-current.bc-site-edit .bc-site-map--form'),
      legend: document.querySelector('.page-current.bc-site-edit .bc-site-edit--legend')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
    }));
    expect(`${label}: the world map's sites are on the new site's map, with the diver's sites and the legend`, { dots: true, shown: true, yours: true, search: true, cross: true, form: true, legend: 'VossitesCartemondialeB+' }, { dots, shown: map.dots, yours: map.yours, search: map.search, cross: map.cross, form: map.form, legend: map.legend.replace(/ /g, '') });
    if (process.env.BC_SHOTS) await shot(tab, `new-site-${label}-map`);

    // « Nom »: the suggestions, nearest first, each with its source and distance.
    const nameField = '.page-current.bc-site-edit .bc-suggest-field input[role="combobox"]';
    await type(tab, nameField, 'escou');
    await until(tab, () => document.querySelectorAll('.page-current .bc-suggest-field--list [role="option"]').length >= 3);
    const list = await tab.run(() => {
      const items = [...document.querySelectorAll('.page-current .bc-suggest-field--list [role="option"]')];
      const field = document.querySelector('.page-current.bc-site-edit .bc-suggest-field input[role="combobox"]');
      return {
        names: items.map((e) => e.querySelector('.bc-suggest-field--value')?.textContent.trim()).join('|'),
        sources: items.map((e) => e.querySelector('.bc-suggest-field--detail')?.textContent.split(' · ')[0].trim()).join('|'),
        distances: items.every((e) => /· à [\d,\s]+(m|km|pi|mi)$/u.test(e.querySelector('.bc-suggest-field--detail')?.textContent.trim() ?? '')),
        expanded: field?.getAttribute('aria-expanded'),
        controls: !!field?.getAttribute('aria-controls') && document.getElementById(field.getAttribute('aria-controls'))?.getAttribute('role') === 'listbox',
      };
    });
    expect(`${label}: « Nom » lists the logbook's and the world map's sites, nearest first, with the source and the distance`, { names: ORDER, sources: SOURCES, distances: true, expanded: 'true', controls: true }, list);
    if (process.env.BC_SHOTS) await shot(tab, `new-site-${label}-suggestions`);

    // The arrows and Entrée choose the logbook's site: « Utiliser ce site » is offered.
    await key(tab, nameField, 'ArrowDown');
    await key(tab, nameField, 'ArrowDown');
    const active = await tab.run(() => document.querySelector('.page-current .bc-suggest-field--list [aria-selected="true"] .bc-suggest-field--value')?.textContent.trim());
    await key(tab, nameField, 'Enter');
    await sleep(300);
    const offer = await tab.run(() => ({
      text: document.querySelector('.page-current .bc-site-edit--nearby span')?.textContent.trim() ?? '',
      button: document.querySelector('.page-current .bc-site-edit--nearby button')?.textContent.trim() ?? '',
      name: document.querySelector('.page-current.bc-site-edit .bc-suggest-field input')?.value,
      list: !!document.querySelector('.page-current .bc-suggest-field--list'),
    }));
    expect(`${label}: the second suggestion chosen with the arrows and Entrée is the logbook's, and « Utiliser ce site » is offered`, { active: 'Les Escoumins', text: 'Ce site est déjà dans votre carnet : Les Escoumins.', button: 'Utiliser ce site', name: 'Les Escoumins', list: false }, { active, ...offer });
    if (process.env.BC_SHOTS) await shot(tab, `new-site-${label}-use-logbook`);

    // Échap closes the list without leaving the page.
    await type(tab, nameField, 'escou');
    await until(tab, () => !!document.querySelector('.page-current .bc-suggest-field--list'));
    await key(tab, nameField, 'Escape');
    await sleep(200);
    expect(`${label}: Échap closes the list, the page stays`, { list: false, page: true }, await tab.run(() => ({ list: !!document.querySelector('.page-current .bc-suggest-field--list'), page: !!document.querySelector('.page-current.bc-site-edit') })));

    // Selecting a world map's dot: the site is added to the logbook and used (its page opens).
    await tab.run(() => (document.querySelector('.page-current.bc-site-edit .bc-site-map--base-site[data-base-id="9001"]').click(), 1));
    const opened = await until(tab, () => /^\/sites\/\d+$/.test(document.querySelector('.views > .view.tab-active').f7View.router.currentRoute.url));
    await sleep(800);
    if (process.env.BC_SHOTS) await shot(tab, `new-site-${label}-world-used`);
    expect(`${label}: selecting a world map's dot adds it to the logbook and opens it`, { opened: true, title: true }, { opened, title: await tab.run(() => document.querySelector('.views > .view.tab-active').textContent.includes('Mur des Escoumins')) });
    expect(`${label}: the site made from the world map is deleted again`, { deleted: 1 }, { deleted: await cleanUp(tab) });
    void route;

    // Without Benthic+: no world map's site on the map nor in the list.
    if (label === 'phone') {
      await tab.run(() => window.__benthicPlusAccount({ signedIn: false, subscribed: false }));
      await sleep(600);
      await go(tab, `/sites/new?lat=${Math.round(AT.lat * 1e6)}&lon=${Math.round(AT.lon * 1e6)}`);
      await until(tab, () => !!document.querySelector('.page-current.bc-site-edit .bc-site-map'));
      await sleep(1500);
      await type(tab, nameField, 'escou');
      await until(tab, () => !!document.querySelector('.page-current .bc-suggest-field--list'));
      await sleep(300);
      const free = await tab.run(() => ({
        dots: document.querySelectorAll('.page-current.bc-site-edit .bc-site-map--base-site').length,
        names: [...document.querySelectorAll('.page-current .bc-suggest-field--list .bc-suggest-field--value')].map((e) => e.textContent.trim()).join('|'),
        legend: document.querySelector('.page-current.bc-site-edit .bc-site-edit--legend')?.textContent.includes('Carte mondiale') ?? false,
      }));
      expect('phone, free: no world map dot, the logbook only in the list, no world map in the legend', { dots: 0, names: 'Les Escoumins', legend: false }, free);
      if (process.env.BC_SHOTS) await shot(tab, 'new-site-phone-free');
    }
    tab.ws.close();
  }

  // --- Desktop: the new-site card of the Sites map ---
  console.log('Desktop, 1400x900: the new-site card and the world map');
  const tab = await openTab(1400, 900, false, false, true, { theme: 'md' });
  await until(tab, () => !!document.querySelector('.bc-desktop-logbook--row'));
  await tab.run(() => window.__benthicPlusAccount({ signedIn: true, subscribed: true, email: 'diver@benthic.test' }));
  await sleep(1200);
  await tab.run(installWorld, WORLD);
  await tapText(tab, '^\\s*Sites\\s*$', 'body');
  await until(tab, () => document.querySelectorAll('.bc-desktop-sites--row').length > 0);
  await sleep(1200);
  await tab.run(() => (document.querySelector('.bc-desktop-sites--new').click(), 1));
  await until(tab, () => !!document.querySelector('.bc-site-form--card'));
  await sleep(400);
  // The position typed (Entrée keeps it): the map goes there and the world map's sites around show.
  // The card as bureau-sites-nouveau draws it: ✕ before the title, the instruction under it, no text under the fields, the
  // placeholders of Description and Notes, the blue « Ajouter le site ».
  const look = await tab.run(() => {
    const c = document.querySelector('.bc-site-form--card');
    const head = c.querySelector('.bc-site-form--card-head');
    return {
      first: head.firstElementChild?.classList.contains('bc-site-form--close'),
      subtitle: c.querySelector('.bc-site-form--subtitle')?.textContent.trim(),
      // The coordinates' error line is always there (reserved, empty): only a note with text is a hint.
      notes: [...c.querySelectorAll('.bc-site-field--note')].filter((n) => n.textContent.trim()).length,
      description: document.getElementById('bc-new-description')?.getAttribute('placeholder'),
      notesPlaceholder: document.getElementById('bc-new-notes')?.getAttribute('placeholder'),
      blue: getComputedStyle(c.querySelector('.bc-site-form--filled')).backgroundColor,
    };
  });
  expect('desktop: the new-site card has ✕ first, its instruction, no hint under the fields, the placeholders and the blue button', { first: true, subtitle: 'Placez l’épingle sur la carte ou entrez les coordonnées', notes: 0, description: 'Ajouter une description', notesPlaceholder: 'Ajouter des notes', blue: 'rgb(17, 68, 119)' }, look);
  // A bad position: its message floats under the field, the card keeps its height.
  const before = await tab.run(() => document.querySelector('.bc-site-form--card').getBoundingClientRect().height);
  await type(tab, '#bc-new-coords', 'abc');
  await sleep(300);
  const bad = await tab.run(() => ({ error: document.querySelector('.bc-site-form--card .bc-site-field--error')?.textContent.trim() ?? '', height: document.querySelector('.bc-site-form--card').getBoundingClientRect().height }));
  expect('desktop: a position that cannot be read shows its message without changing the card\'s height', { error: true, same: true }, { error: bad.error !== '', same: Math.abs(bad.height - before) < 1 });
  if (process.env.BC_SHOTS) await shot(tab, 'new-site-desktop-error');
  await type(tab, '#bc-new-coords', `${AT.lat}, ${AT.lon}`);
  await key(tab, '#bc-new-coords', 'Enter');
  // The world map's sites around, as dots or grouped in a numbered disc (lib/shared-clusters.js) at the map's zoom.
  const shownCount = () =>
    document.querySelectorAll('.bc-desktop-site-map--shared').length +
    [...document.querySelectorAll('.bc-desktop-site-map--shared-cluster')].reduce((n, e) => n + Number(e.textContent.replace(/\D/g, '') || 0), 0);
  const deskDots = await until(tab, (f) => new Function(`return (${f})()`)() >= 3, shownCount.toString());
  await sleep(1500);
  expect('desktop: the three world map\'s sites are on the Sites map while the new-site card is open', { dots: true }, { dots: deskDots });
  if (process.env.BC_SHOTS) await shot(tab, 'new-site-desktop-map');

  await type(tab, '#bc-new-name', 'escou');
  await until(tab, () => document.querySelectorAll('.bc-site-field--list [role="option"]').length >= 3);
  const deskList = await tab.run(() => {
    const items = [...document.querySelectorAll('.bc-site-field--list [role="option"]')];
    const field = document.getElementById('bc-new-name');
    return {
      names: items.map((e) => e.querySelector('.bc-site-field--option-site > span')?.textContent.trim()).join('|'),
      sources: items.map((e) => e.querySelector('.bc-site-field--detail')?.textContent.split(' · ')[0].trim()).join('|'),
      distances: items.every((e) => /· à [\d,\s]+(m|km|pi|mi)$/u.test(e.querySelector('.bc-site-field--detail')?.textContent.trim() ?? '')),
      role: field.getAttribute('role'),
      expanded: field.getAttribute('aria-expanded'),
      ghost: !!document.querySelector('.bc-site-field--ghost'),
    };
  });
  expect('desktop: « Nom » lists both sources nearest first, with the source and the distance, and no grey completion', { names: ORDER, sources: SOURCES, distances: true, role: 'combobox', expanded: 'true', ghost: false }, deskList);
  if (process.env.BC_SHOTS) await shot(tab, 'new-site-desktop-suggestions');

  await key(tab, '#bc-new-name', 'ArrowDown');
  await key(tab, '#bc-new-name', 'ArrowDown');
  await key(tab, '#bc-new-name', 'Enter');
  await sleep(400);
  const deskOffer = await tab.run(() => ({
    text: document.querySelector('.bc-site-form--card .bc-site-form--notice p')?.textContent.trim() ?? '',
    button: document.querySelector('.bc-site-form--card .bc-site-form--notice button')?.textContent.trim() ?? '',
    card: !!document.querySelector('.bc-site-form--card'),
  }));
  expect('desktop: the logbook\'s suggestion chosen with the keys offers « Utiliser ce site », the card stays', { text: 'Ce site est déjà dans votre carnet : Les Escoumins.', button: 'Utiliser ce site', card: true }, deskOffer);
  if (process.env.BC_SHOTS) await shot(tab, 'new-site-desktop-use-logbook');

  // A click on a world map's dot: the site is added and selected in the list, the card closes.
  // A numbered disc zooms in until « Mur des Escoumins » has its own dot.
  for (let i = 0; i < 6; i++) {
    const found = await tab.run(() => [...document.querySelectorAll('.bc-desktop-site-map--shared')].some((e) => e.getAttribute('aria-label') === 'Mur des Escoumins'));
    if (found) break;
    await tab.run(() => (document.querySelector('.bc-desktop-site-map--shared-cluster')?.click(), 1));
    await sleep(1200);
  }
  await tab.run(() => ([...document.querySelectorAll('.bc-desktop-site-map--shared')].find((e) => e.getAttribute('aria-label') === 'Mur des Escoumins').click(), 1));
  await until(tab, () => !document.querySelector('.bc-site-form--card'));
  await sleep(800);
  expect('desktop: a click on a world map\'s dot adds it and selects it in the list', { card: false, selected: 'Mur des Escoumins' }, await tab.run(() => ({ card: !!document.querySelector('.bc-site-form--card'), selected: document.querySelector('.bc-desktop-sites--selected .bc-desktop-sites--site')?.textContent.trim() ?? '' })));
  expect('desktop: the site made from the world map is deleted again', { deleted: 1 }, { deleted: await cleanUp(tab) });
  tab.ws.close();
}
