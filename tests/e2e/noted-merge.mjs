// SPDX-License-Identifier: GPL-2.0
// Dives noted by hand merged with the downloaded ones (task 2026-12-17-614), run by tests/e2e/navigation.mjs
// (`--noted-merge-only`). The core is the real one (the desktop host); only the dive computer is replaced: its dives go into the
// core as a download leaves them (an import of a small Subsurface file, one undoable step), through the real « Télécharger des
// plongées » screen and its end (`afterDownload`). The dives noted by hand are Subsurface's "manually added dive", as Benthic's
// own entry makes them. tests/visual/noted-merge-614.json uses the same kit (`notedMergeKit`) for the screenshots.

/**
 * Runs in the page: removes the dives of November 2026 onward, adds the dives noted by hand, and replaces the dive computer by
 * one whose download brings `measured` (the Bluetooth scan finds a Perdix 2). Window.__nm.emit sends the scan's events.
 * @param {{ noted: { n: number, site: string, date: string, minutes?: number, depthM?: number, buddy?: string, notes?: string }[], measured: { date: string, minutes: number, depthM: number }[], feet?: boolean }} spec
 */
export async function notedMergeKit(spec) {
  const url = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /benthic-core[^/]*(\/core-api)?\.js|core-api\.js/.test(n));
  const { BenthicCore: core } = await import(url);
  const { logbook, ensureBenthicIds } = await import('/src/lib/logbook.svelte.js');
  const xmlText = (s) => String(s).replace(/&/g, '&amp;').replace(/'/g, '&apos;').replace(/</g, '&lt;');
  const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
  const real = window.__nmReal ?? (window.__nmReal = { importDives: core.importDives.bind(core), addListener: core.addListener.bind(core) });
  // A clean November: what an earlier run left goes.
  const old = (await core.listLoadedDives()).filter((d) => d.date >= '2026-11-01').map((d) => d.id);
  if (old.length) await core.deleteDive({ ids: old });
  const sites = [...new Set(spec.noted.map((d) => d.site))];
  const uuid = (i) => (0x5eed0000 + i).toString(16);
  const noted = `<divelog program='subsurface' version='3'><settings></settings><divesites>${sites
    .map((s, i) => `<site uuid='${uuid(i)}' name='${xmlText(s)}'/>`)
    .join('')}</divesites><dives>${spec.noted
    .map((d) => {
      const [date, time] = d.date.split('T');
      const minutes = d.minutes ?? 40;
      return `<dive number='${d.n}' divesiteid='${uuid(sites.indexOf(d.site))}' date='${date}' time='${time}:00' duration='${minutes}:00 min'>${d.buddy ? `<buddy>${xmlText(d.buddy)}</buddy>` : ''}${d.notes ? `<notes>${xmlText(d.notes)}</notes>` : ''}<divecomputer model='manually added dive'>${d.depthM ? `<depth max='${d.depthM} m' />` : ''}</divecomputer></dive>`;
    })
    .join('')}</dives></divelog>`;
  if (spec.noted.length) await real.importDives({ name: 'noted.ssrf', data: b64(noted) });
  if (spec.feet) await core.setPrefs({ changes: { unitSystem: 'personalize', length: 'ft' } });
  logbook.prefs = await core.getPrefs();
  logbook.dives = await core.listLoadedDives();
  await ensureBenthicIds();

  // The computer: found by the scan, its download brings the dives.
  const listeners = {};
  const faked = ['bluetoothDevice', 'bluetoothScanStopped', 'bluetoothPairing', 'downloadProgress'];
  core.addListener = async (name, fn) => {
    if (!faked.includes(name)) return real.addListener(name, fn);
    (listeners[name] ||= []).push(fn);
    return { remove: async () => (listeners[name] = listeners[name].filter((f) => f !== fn)) };
  };
  const emit = (name, payload) => (listeners[name] ?? []).forEach((fn) => fn(payload));
  core.bluetoothStatus = async () => ({ bluetooth: 'on', permission: 'granted' });
  core.bluetoothModels = async () => [{ vendor: 'Shearwater', products: [{ name: 'Perdix 2', ble: true, classic: false }] }];
  core.startBluetoothScan = async () => undefined;
  core.stopBluetoothScan = async () => undefined;
  core.cancelDownload = async () => undefined;
  core.downloadPartial = async () => ({ dives: 0 });
  const profile = (m) => [0, 0, 120, 8000, 600, m.depthM * 1000, m.minutes * 30, m.depthM * 700, m.minutes * 55, 4000, m.minutes * 60, 0];
  const measured = `<divelog program='subsurface' version='3'><settings></settings><divesites></divesites><dives>${spec.measured
    .map((m, i) => {
      const [date, time] = m.date.split('T');
      return `<dive date='${date}' time='${time}:00' duration='${m.minutes}:00 min'><divecomputer model='Shearwater Perdix 2' deviceid='e2e00614' diveid='${(0x6140 + i).toString(16)}'><depth max='${m.depthM} m' /><temperature water='27.0 C' />${profile(m)
        .reduce((out, v, k, a) => (k % 2 ? out : [...out, [v, a[k + 1]]]), [])
        .map(([t, mm]) => `<sample time='${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} min' depth='${mm / 1000} m' />`)
        .join('')}</divecomputer></dive>`;
    })
    .join('')}</dives></divelog>`;
  core.downloadDives = async () => {
    const received = spec.measured.map((m) => ({ date: `${m.date}:00`, maxDepthMm: m.depthM * 1000, durationSeconds: m.minutes * 60, profile: profile(m) }));
    emit('downloadProgress', { state: 'connected', fraction: 1, dives: received.length, newDives: received });
    const r = await real.importDives({ name: 'perdix.ssrf', data: b64(measured) });
    return { downloaded: spec.measured.length, undo: r.undo, redo: '', list: r.list, diveComputerList: [] };
  };
  if (!window.__nmErrors) {
    window.__nmErrors = [];
    window.addEventListener('error', (e) => window.__nmErrors.push(String(e.message)));
    window.addEventListener('unhandledrejection', (e) => window.__nmErrors.push(String(e.reason?.stack ?? e.reason)));
    const ce = console.error.bind(console);
    console.error = (...a) => (window.__nmErrors.push(a.map((x) => String(x?.stack ?? x)).join(' ')), ce(...a));
  }
  window.__nm = { core, emit, found: () => emit('bluetoothDevice', { mac: 'AA:BB:CC:DD:EE:01', name: 'Perdix 2', le: true, classic: false, computer: { vendor: 'Shearwater', product: 'Perdix 2' } }) };
  return 1;
}

/** The six dives noted on the boat (mock-ups *-telechargement-fusion) and the computer's six. */
export const AUTO = {
  feet: true,
  noted: [
    { n: 41, site: "Mary's Place", date: '2026-11-08T12:00', buddy: 'Julie', notes: 'Turtle', minutes: 52 },
    { n: 42, site: 'Spooky Channel', date: '2026-11-08T12:01', buddy: 'Julie', notes: 'Eel', minutes: 61 },
    { n: 43, site: 'Hole in the Wall', date: '2026-11-08T12:02', buddy: 'Julie', minutes: 48 },
    { n: 44, site: 'Overheat Reef', date: '2026-11-08T12:03', buddy: 'Julie', minutes: 40 },
    { n: 45, site: 'West End Wall', date: '2026-11-09T12:00', buddy: 'Julie', minutes: 45 },
    { n: 46, site: "Bear's Den", date: '2026-11-09T12:01', buddy: 'Julie', minutes: 55 },
  ],
  measured: [
    { date: '2026-11-08T08:05', minutes: 52, depthM: 25 },
    { date: '2026-11-08T10:42', minutes: 61, depthM: 18 },
    { date: '2026-11-08T14:10', minutes: 48, depthM: 20.1 },
    { date: '2026-11-08T16:35', minutes: 40, depthM: 11.9 },
    { date: '2026-11-09T09:15', minutes: 72, depthM: 20.7 },
    { date: '2026-11-09T13:40', minutes: 55, depthM: 14.9 },
  ],
};

/** Mock-ups *-telechargement-fusion-manuelle: a dive without a note on 11 November, two notes of 20 November. */
export const MANUAL = {
  feet: true,
  noted: [
    { n: 47, site: 'Spotted Bay', date: '2026-11-10T12:00', buddy: 'Julie', minutes: 58 },
    { n: 48, site: 'Cordelia Banks', date: '2026-11-10T12:01', buddy: 'Julie', minutes: 50 },
    { n: 49, site: 'Pigeon Cay', date: '2026-11-20T08:00', buddy: 'Julie', minutes: 61 },
    { n: 50, site: 'Blue Channel', date: '2026-11-20T08:01', buddy: 'Julie' },
  ],
  measured: [
    { date: '2026-11-10T09:05', minutes: 58, depthM: 22 },
    { date: '2026-11-10T13:30', minutes: 50, depthM: 13.7 },
    { date: '2026-11-11T08:50', minutes: 61, depthM: 23.5 },
  ],
};

/** Mock-ups *-telechargement-fin-fusion: the four dives of 8 November. */
export const FOUR = { feet: true, noted: AUTO.noted.slice(0, 4), measured: AUTO.measured.slice(0, 4) };

/** @param {object} h the harness of navigation.mjs */
export async function notedMergeFlows(h) {
  const { openTab, sleep, expect, waitIn } = h;
  console.log('Noted merge: phone 390x844');
  const tab = await openTab(390, 844, true, false, false, { theme: 'md' });

  /** Opens « Télécharger des plongées » and downloads from the simulated Perdix 2. */
  const download = async () => {
    await tab.run(() => ((document.querySelector('.views .tab-active.view, .views > .view.tab-active') || document.querySelector('.view-main')).f7View.router.navigate('/download'), 1));
    await sleep(1500);
    await tab.run(() => (window.__nm.found(), 1));
    await sleep(300);
    await tab.run(() => {
      const b = [...document.querySelectorAll('.page-current:not(.bc-welcome-release) button')].find((x) => /^Télécharger( depuis Perdix 2)?$/.test(x.textContent.trim()) || x.getAttribute('aria-label') === 'Télécharger depuis Perdix 2');
      b?.click();
      return !!b;
    });
    await waitIn(tab, () => !!document.querySelector('.page-current:not(.bc-welcome-release) .bc-noted-merge, .page-current:not(.bc-welcome-release) .bc-download--disc-ok'), null, 15000);
  };
  const click = (pattern) =>
    tab.run((p) => {
      const re = new RegExp(p);
      const b = [...document.querySelectorAll('.page-current:not(.bc-welcome-release) button, .toast button, .toast a')].find((x) => re.test(x.textContent.trim().replace(/\s+/g, ' ')));
      b?.click();
      return !!b;
    }, pattern);
  /** The screen: its title, its cards, the buttons. */
  const screen = () =>
    tab.run(() => {
      const page = document.querySelector('.page-current:not(.bc-welcome-release)');
      const texts = (sel) => [...page.querySelectorAll(sel)].map((e) => e.textContent.trim().replace(/\s+/g, ' '));
      return {
        title: texts('.bc-noted-merge--title, .bc-download--title')[0] ?? '',
        cards: page.querySelectorAll('.bc-noted-merge--card').length,
        checks: texts('.bc-noted-merge--check'),
        alone: texts('.bc-noted-merge--alone .bc-noted-merge--headline'),
        fields: texts('.bc-noted-merge--field-value'),
        buttons: texts('.bc-download--actions button'),
        rows: texts('.bc-download-dives--number'),
      };
    });
  /** The dives of November 2026 in the core: number, date, site, noted. */
  const dives = () =>
    tab.run(async () => (await window.__nm.core.listLoadedDives()).filter((d) => d.date >= '2026-11-01').map((d) => `${d.number}|${d.date.slice(5, 16)}|${d.site}|${d.noted ? 'noted' : 'dc'}`));

  // 1. Six notes, six dives, as many each day: the automatic screen pairs them in order.
  await tab.run(notedMergeKit, AUTO);
  await download();
  let now = await screen();
  expect('noted merge: the automatic screen', { title: '6 plongées notées à la main', cards: 6, buttons: 'Modifier les paires|Fusionner les 6 plongées|Garder séparées' }, { title: now.title, cards: now.cards, buttons: now.buttons.join('|') });
  expect('noted merge: « À vérifier » above 30 %', { checks: 'À vérifier : 45 min notées, 72 min mesurées' }, { checks: now.checks.join('|') });
  await click('^Fusionner les 6 plongées$');
  await waitIn(tab, () => !!document.querySelector('.page-current:not(.bc-welcome-release) .bc-download--disc-ok'), null, 8000);
  now = await screen();
  // The end step as drawn: « Plongées reçues », oldest first, « 2026-11-08, 8 h 05 » (android-telechargement-fin-fusion).
  const endList = await tab.run(() => ({
    heading: document.querySelector('.page-current:not(.bc-welcome-release) .bc-download--list-heading')?.textContent.trim() ?? '',
    when: document.querySelector('.page-current:not(.bc-welcome-release) .bc-download-dives--supporting')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
  }));
  expect('noted merge: the end screen', { title: '6 plongées complétées', first: "N° 41 · Mary's Place", heading: 'Plongées reçues', when: '2026-11-08, 8 h 05' }, { title: now.title, first: now.rows[0] ?? '', ...endList });
  expect(
    'noted merge: the measurements of the computer, the notes’ numbers and sites',
    { dives: "41|11-08T08:05|Mary's Place|dc 42|11-08T10:42|Spooky Channel|dc 43|11-08T14:10|Hole in the Wall|dc 44|11-08T16:35|Overheat Reef|dc 45|11-09T09:15|West End Wall|dc 46|11-09T13:40|Bear's Den|dc" },
    { dives: (await dives()).join(' ') },
  );
  const kept = await tab.run(async () => {
    const d = (await window.__nm.core.listLoadedDives()).find((x) => x.number === 41);
    const full = await window.__nm.core.getDive({ id: d.id });
    return `${full.buddies.join(',')}|${full.notes}|${full.durationSeconds}`;
  });
  expect('noted merge: the buddies and notes stay', { kept: 'Julie|Turtle|3120' }, { kept });
  // « Annuler » of the message: the dives come back separate.
  await click('^Annuler$');
  await sleep(1200);
  now = await screen();
  expect('noted merge: « Annuler » undoes the merge', { title: '6 nouvelles plongées', dives: 12, noted: 6 }, { title: now.title, dives: (await dives()).length, noted: (await dives()).filter((d) => d.endsWith('noted')).length });
  await click('^Terminer$');
  await sleep(800);

  // 2. « Garder séparées » adds the dives as before.
  await tab.run(notedMergeKit, FOUR);
  await download();
  await click('^Garder séparées$');
  await sleep(600);
  now = await screen();
  expect('noted merge: « Garder séparées » ends as before', { title: '4 nouvelles plongées', dives: 8 }, { title: now.title, dives: (await dives()).length });
  await click('^Terminer$');
  await sleep(800);

  // 3. Unequal counts: the screen where the diver pairs them.
  await tab.run(notedMergeKit, MANUAL);
  await download();
  now = await screen();
  expect(
    'noted merge: the manual screen, its guesses and the note left alone',
    { title: 'Apparier les plongées', fields: 'N° 47 · Spotted Bay|N° 48 · Cordelia Banks|Aucune : ajouter telle quelle', alone: '', buttons: 'Fusionner les 2 plongées|Garder séparées' },
    { title: now.title, fields: now.fields.join('|'), alone: now.alone.join('|'), buttons: now.buttons.join('|') },
  );
  // The 13 h 30 dive gets no note: N° 48 is left alone; the 11 November dive takes N° 49 from « Autres plongées notées à la main ».
  const picker = async (index, option) =>
    tab.run(
      async ([i, o]) => {
        document.querySelectorAll('.page-current:not(.bc-welcome-release) .bc-noted-merge--field')[i].click();
        await new Promise((r) => setTimeout(r, 200));
        const list = document.querySelector('.page-current:not(.bc-welcome-release) .bc-noted-merge--list');
        const texts = [...list.children].map((c) => c.textContent.trim().replace(/\s+/g, ' '));
        [...list.querySelectorAll('[role=option]')].find((b) => b.textContent.trim().startsWith(o))?.click();
        return texts;
      },
      [index, option],
    );
  await picker(1, 'Aucune');
  const options = await picker(2, 'N° 49');
  now = await screen();
  expect(
    'noted merge: « Aucune », the dashed card, « Autres plongées notées à la main »',
    { options: 'Aucune : ajouter telle quelle|Autres plongées notées à la main|N° 47 · Spotted Bay', alone: 'N° 48 · Cordelia Banks', fields: 'N° 47 · Spotted Bay|Aucune : ajouter telle quelle|N° 49 · Pigeon Cay' },
    { options: options.slice(0, 3).map((o) => o.replace(/(Notée|\d{4}-\d{2}-\d{2},).*/, '').trim()).join('|'), alone: now.alone.join('|'), fields: now.fields.join('|') },
  );
  await click('^Fusionner les 2 plongées$');
  await waitIn(tab, () => !!document.querySelector('.page-current:not(.bc-welcome-release) .bc-download--disc-ok'), null, 8000);
  // The dive of 10 November left alone keeps no number: like a real download, the import numbers only dives that come after
  // the logbook's last one, and the notes of 20 November are later.
  expect(
    'noted merge: the pairs chosen are merged, the rest stays',
    { dives: "47|11-10T09:05|Spotted Bay|dc 48|11-10T12:01|Cordelia Banks|noted 0|11-10T13:30||dc 49|11-11T08:50|Pigeon Cay|dc 50|11-20T08:01|Blue Channel|noted" },
    { dives: (await dives()).join(' ') },
  );
  await click('^Terminer$');
  await sleep(800);
  tab.ws.close();

  // 4. The desktop: Ctrl+Z on the end step, and a file import offers the same screen.
  console.log('Noted merge: desktop 1280x800');
  const desk = await openTab(1280, 800, false, false, true, { theme: 'md' });
  await desk.run(notedMergeKit, FOUR);
  await desk.run(() => ((document.querySelector('.views .tab-active.view, .views > .view.tab-active') || document.querySelector('.view-main')).f7View.router.navigate('/download'), 1));
  await sleep(1500);
  await desk.run(() => (window.__nm.found(), 1));
  await sleep(300);
  await desk.run(() => {
    const b = [...document.querySelectorAll('.page.bc-download button')].find((x) => x.getAttribute('aria-label') === 'Télécharger depuis Perdix 2' || /^Télécharger$/.test(x.textContent.trim()));
    b?.click();
    return !!b;
  });
  await waitIn(desk, () => !!document.querySelector('.page.bc-download .bc-noted-merge'), null, 15000);
  await desk.run(() => ([...document.querySelectorAll('.page.bc-download button')].find((x) => /^Fusionner les 4 plongées$/.test(x.textContent.trim().replace(/\s+/g, ' ')))?.click(), 1));
  await waitIn(desk, () => !!document.querySelector('.page.bc-download .bc-download--disc-ok'), null, 8000);
  await desk.run(() => (window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })), 1));
  await sleep(1200);
  const afterUndo = await desk.run(async () => ({
    title: document.querySelector('.page.bc-download .bc-download--title')?.textContent.replace(/\s+/g, ' ').trim(),
    noted: (await window.__nm.core.listLoadedDives()).filter((d) => d.date >= '2026-11-01' && d.noted).length,
  }));
  expect('noted merge: Ctrl+Z undoes the merge on the desktop', { title: '4 nouvelles plongées', noted: 4 }, afterUndo);
  await desk.run(() => ([...document.querySelectorAll('.page-current:not(.bc-welcome-release) button')].find((x) => /^Terminer$/.test(x.textContent.trim().replace(/\s+/g, ' ')))?.click(), 1));
  await sleep(800);

  // A file import: the same screen, then the logbook with « N plongées fusionnées ».
  await desk.run(notedMergeKit, { ...FOUR, measured: [] });
  const imported = await desk.run(async (spec) => {
    const { importData } = await import('/src/lib/logbook.svelte.js');
    const { afterImport } = await import('/src/lib/noted-merge.svelte.js');
    const xml = `<divelog program='subsurface' version='3'><settings></settings><divesites></divesites><dives>${spec.measured
      .map((m) => `<dive date='${m.date.slice(0, 10)}' time='${m.date.slice(11)}:00' duration='${m.minutes}:00 min'><divecomputer model='Shearwater Perdix 2' deviceid='e2e00615'><depth max='${m.depthM} m' /><sample time='0:00 min' depth='0.0 m' /><sample time='10:00 min' depth='${m.depthM} m' /><sample time='${m.minutes}:00 min' depth='0.0 m' /></divecomputer></dive>`)
      .join('')}</dives></divelog>`;
    const n = await importData('perdix.xml', btoa(xml));
    await afterImport((document.querySelector('.views .tab-active.view, .views > .view.tab-active') || document.querySelector('.view-main')).f7View.router, `${n} plongées importées`);
    return n;
  }, FOUR);
  await waitIn(desk, () => !!document.querySelector('.page-current:not(.bc-welcome-release) .bc-noted-merge'), null, 8000);
  const importScreen = await desk.run(() => ({
    title: document.querySelector('.page-current:not(.bc-welcome-release) .bc-noted-merge--title')?.textContent.replace(/\s+/g, ' ').trim(),
    line: document.querySelector('.page-current:not(.bc-welcome-release) .bc-noted-merge--card .bc-noted-merge--row:last-of-type .bc-noted-merge--supporting')?.textContent.trim(),
  }));
  expect('noted merge: a file import offers the same screen', { imported: 4, title: '4 plongées notées à la main', line: 'Importée' }, { imported, ...importScreen });
  await desk.run(() => ([...document.querySelectorAll('.page-current:not(.bc-welcome-release) button')].find((x) => /^Fusionner les 4 plongées$/.test(x.textContent.trim().replace(/\s+/g, ' ')))?.click(), 1));
  await waitIn(desk, () => !!document.querySelector('.page.bc-download .bc-download--disc-ok'), null, 8000);
  const afterImportMerge = await desk.run(async () => ({
    title: document.querySelector('.page.bc-download .bc-download--title')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
    text: document.querySelector('.page.bc-download .bc-download--text')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
    first: document.querySelector('.page.bc-download .bc-download-dives--number')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
    toast: [...document.querySelectorAll('.toast')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()).join(' | '),
    noted: (await window.__nm.core.listLoadedDives()).filter((d) => d.date >= '2026-11-01' && d.noted).length,
  }));
  expect(
    'noted merge: the import\'s merge ends on the end step, with its message',
    { noted: 0, title: '4 plongées complétées', text: 'Importées et fusionnées avec les plongées notées à la main.', first: "N° 41 · Mary's Place", toast: true },
    { ...afterImportMerge, toast: /4 plongées fusionnées/.test(afterImportMerge.toast) },
  );
  await desk.run(() => ([...document.querySelectorAll('.page.bc-download button')].find((x) => /^Terminer$/.test(x.textContent.trim()))?.click(), 1));
  await sleep(800);
  // Leave the sample as it was found.
  await desk.run(async () => {
    const old = (await window.__nm.core.listLoadedDives()).filter((d) => d.date >= '2026-11-01').map((d) => d.id);
    if (old.length) await window.__nm.core.deleteDive({ ids: old });
    return 1;
  });
  desk.ws.close();
}
