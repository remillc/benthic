// End-to-end scenarios of the planner in the real, compiled app, on the emulator.
//
// The app's WebView is driven over the Chrome DevTools Protocol (tests/e2e/cdp.mjs):
// the fields are typed into with real input events, the screen is read, and what
// is shown is compared with a reference: the request typed in is rebuilt here with
// its own arithmetic (ft, cuft, psi...), sent to the core directly, and the core's
// answer is formatted with the app's display rules, written again here.
//
// Rules: only the emulator (emulator-5554), with the logbook of the device and NO account (nothing
// leaves the emulator); the run aborts if the app is signed in to any server account (a Benthic
// server session, a git repository, or a Subsurface cloud account configured in the core);
// from first launch it opens the sample logbook on the device; every plan saved is deleted.
//
// usage: node tests/e2e/planner-e2e.mjs        (the app installed and started on the emulator)
import { readFileSync } from 'node:fs';
import { connect, adb, sleep } from './cdp.mjs';

const en = JSON.parse(readFileSync(new URL('../../app/src/i18n/en.json', import.meta.url), 'utf8'));
/** The English text of a key, with {name} replaced. */
const T = (key, params = {}) => {
  let v = key.split('.').reduce((o, k) => o?.[k], en);
  if (typeof v !== 'string') throw new Error(`no text ${key}`);
  for (const [k, x] of Object.entries(params)) v = v.replaceAll(`{${k}}`, x);
  return v;
};

const MM_PER_FT = 304.8;
const ML_PER_CUFT = 28316.8466;
const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' -- ' + detail}`);
};
/** A check: records one line per comparison. */
const same = (name, actual, expected) => {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  record(name, a === e, `got ${a}, expected ${e}`);
};
const yes = (name, ok, detail = '') => record(name, !!ok, detail);

const p = await connect();
const q = (s) => JSON.stringify(s);

// --- the account: abort unless the app has no account --------------------------------
// Only the emulator is ever driven (cdp.mjs), and only a logbook of the device is used: nothing leaves it.
await p.waitFor(`!!window.Capacitor?.Plugins?.BenthicCore && !!document.querySelector('.view-main, .bc-first-launch, [class*="first-launch"]')`, 'the app', 90000).catch(() => {});
const accountState = () =>
  p.eval(`(async () => {
    const core = Capacitor.Plugins.BenthicCore;
    const cloud = await core.configureCloud();
    const session = await core.serverSessionInfo();
    return { cloud: !!cloud.available, mode: cloud.mode ?? '', session: !!session.signedIn };
  })()`);
const acc = await accountState();
if (acc.cloud || acc.session) {
  console.error(`ABORT: the app is signed in to an account (${JSON.stringify(acc)}); nothing was run. The scenarios run on the emulator with the device's own logbook and no account.`);
  process.exit(2);
}
// First launch: open the sample logbook on the device (no account, nothing sent anywhere).
if (!(await p.eval(`Capacitor.Plugins.BenthicCore.listDives().then((r) => r.exists)`))) {
  const link = JSON.stringify(JSON.parse(readFileSync(new URL('../../app/src/i18n/en.json', import.meta.url), 'utf8')).demoLogbook.link);
  await p.waitFor(`[...document.querySelectorAll('button.bc-first-launch--text-button')].some((b) => b.textContent.trim() === ${link} && !b.disabled)`, 'the sample logbook link on first launch', 90000);
  await p.eval(`([...document.querySelectorAll('button.bc-first-launch--text-button')].find((b) => b.textContent.trim() === ${link}).click(), 0)`);
  await p.waitFor(`Capacitor.Plugins.BenthicCore.listDives().then((r) => r.exists)`, 'the sample logbook to open', 120000);
  await sleep(1500);
}
await p.waitFor(`Capacitor.Plugins.BenthicCore.listLoadedDives({}).then((r) => !!r?.json && JSON.parse(r.json).length > 0)`, 'the dives of the logbook', 90000);

// --- hooks in the page ------------------------------------------------------------
async function inject() {
  await p.eval(`(() => {
    const cap = window.Capacitor;
    window.__bcCalls = window.__bcCalls || [];
    if (!cap.__bcHooked) {
      const orig = cap.toNative;
      cap.toNative = function (plugin, method, options) {
        if (plugin === 'BenthicCore') window.__bcCalls.push({ method, options });
        return orig.apply(this, arguments);
      };
      cap.__bcHooked = true;
    }
    window.__od = {
      root() { const all = [...document.querySelectorAll('.bc-planner')].filter((e) => e.offsetParent !== null); return all[all.length - 1] || null; },
      field(text, n = 0) {
        const r = this.root();
        const l = r && [...r.querySelectorAll('label.bc-text-field--label, label.bc-select-field--label, label.bc-combo-field--label, label.bc-number-combo--label, label.bc-button-field--label')].filter((x) => x.textContent.trim() === text)[n];
        return l ? document.getElementById(l.htmlFor) : null;
      },
      // The value a field shows: a text field's value, or the number of a dropdown (Android's
      // SelectField has no input: "50 %" reads "50").
      shown(text, n = 0) {
        const e = this.field(text, n);
        if (e && 'value' in e && e.tagName !== 'BUTTON') return e.value;
        const r = this.root();
        const f = r && [...r.querySelectorAll('.bc-select-field')].filter((x) => x.querySelector('.bc-select-field--label')?.textContent.trim() === text)[n];
        const v = f?.querySelector('.bc-select-field--value')?.textContent ?? '';
        return (v.match(/-?\\d+([.,]\\d+)?/) ?? [''])[0];
      },
      visible(sel, text) {
        // Only what is on the page being shown (earlier pages stay in the stack), or outside any page (menus, dialogs).
        // (elementsFromPoint: a backdrop or a toast over the page does not hide it.)
        const top = document.elementsFromPoint(innerWidth / 2, innerHeight / 2).map((e) => e.closest('.page')).find(Boolean);
        return [...document.querySelectorAll(sel)].filter(
          (e) => e.offsetParent !== null && (!e.closest('.page') || (top && top.contains(e))) && (text === undefined || e.textContent.replace(/\\s+/g, ' ').trim() === text),
        );
      },
    };
  })()`);
}
await inject();

const core = async (method, options = {}) => {
  const json = await p.eval(`Capacitor.Plugins.BenthicCore.${method}(${q(options)}).then((r) => (r && r.json) || null)`);
  return json ? JSON.parse(json) : null;
};
const planCore = (request) => core('planDive', { request });
const planCalls = () => p.eval(`window.__bcCalls.filter((c) => c.method === 'planDive').length`);
const lastRequest = () => p.eval(`(() => { const c = window.__bcCalls.filter((c) => c.method === 'planDive'); return c.length ? c[c.length - 1].options.request : null; })()`);
const go = async (path) => {
  await p.eval(`(document.querySelector('.view-main').f7View.router.navigate(${q(path)}), 0)`);
  await sleep(400);
};
const click = async (sel, text) => {
  const tap = `(() => { const list = __od.visible(${q(sel)}, ${text === undefined ? 'undefined' : q(text)}); const e = list.find((x) => x.closest('.page')) || list[list.length - 1]; if (!e) return false; e.click(); return true; })()`;
  let ok = false;
  for (let i = 0; i < 25 && !ok; i++) {
    ok = await p.eval(tap);
    if (!ok) await sleep(200);
  }
  if (!ok) throw new Error(`nothing to tap: ${sel} ${text ?? ''}`);
  await sleep(250);
};

/** Types into the field with this label (the nth one): real key input, replacing what is there. */
async function type(label, n, text, rounding = 0) {
  const ok = await p.eval(`(() => { const e = __od.field(${q(label)}, ${n}); if (!e) return false; e.scrollIntoView({ block: 'center' }); e.focus(); if (e.select) e.select(); return true; })()`);
  if (!ok) throw new Error(`no field ${label} #${n}`);
  if (text === '') {
    for (const type of ['rawKeyDown', 'keyUp']) await p.send('Input.dispatchKeyEvent', { type, key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
  } else {
    await p.send('Input.insertText', { text });
  }
  const shown = await p.eval(`__od.field(${q(label)}, ${n}).value`);
  // The altitude is kept as a pressure in whole mbar and written back: it may read a few units off.
  if (shown !== text && !(rounding && Math.abs(Number(shown) - Number(text)) <= rounding)) throw new Error(`typed ${text} in ${label}, the field shows ${shown}`);
  if (shown !== text) console.log(`note: ${text} typed in ${label}, the field reads ${shown}`);
  await sleep(120);
}
/**
 * Chooses an option of a dropdown by its value: a native select (iOS), or the
 * Android menu of SelectField (and of the planner's ChoiceField), opened with
 * its trigger and tapped on the option carrying that data-value.
 */
async function choose(label, n, value) {
  const native = await p.eval(`(() => { const e = __od.field(${q(label)}, ${n}); if (!e || e.tagName !== 'SELECT') return null; e.value = ${q(value)}; e.dispatchEvent(new Event('change', { bubbles: true })); return e.value === ${q(value)}; })()`);
  let ok = native;
  if (native === null) {
    const opened = await p.eval(`(() => { const r = __od.root(); const f = r && [...r.querySelectorAll('.bc-select-field')].filter((x) => x.querySelector('.bc-select-field--label')?.textContent.trim() === ${q(label)})[${n}]; const b = f?.querySelector('.bc-select-field--trigger'); if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true; })()`);
    if (opened) {
      await sleep(250);
      ok = await p.eval(`(() => { const o = [...document.querySelectorAll('.bc-select-field--menu [data-value]')].find((x) => x.dataset.value === ${q(value)}); if (!o) return false; o.click(); return true; })()`);
    }
  }
  if (!ok) throw new Error(`cannot choose ${value} in ${label}`);
  await sleep(150);
}
/** Waits until the plan has been calculated again and shown (no new calculation for a moment). */
async function settle() {
  let last = -1;
  let stable = 0;
  for (let i = 0; i < 120; i++) {
    const n = await planCalls();
    const busy = await p.eval(`!!__od.root()?.querySelector('.skeleton-block')`);
    stable = n === last && !busy ? stable + 1 : 0;
    last = n;
    if (stable >= 4) return;
    await sleep(150);
  }
  throw new Error('the plan did not settle');
}
/** What the planner screen shows. */
const read = () =>
  p.eval(`(() => {
    const r = __od.root();
    const o = r.querySelector('.bc-planner--outcome');
    const text = (e) => e.textContent.replace(/\\s+/g, ' ').trim();
    // The result card (tasks 93 to 95): one block per gas (total, then the used and
    // reserve volumes of its legend, a missing reserve read as 0), the MOD alarm row,
    // and the oxygen block (CNS, then OTU).
    const gases = [...o.querySelectorAll('.bc-planner--card .bc-planner--volume:not(.bc-planner--oxygen)')].map((e) => {
      const parts = [...e.querySelectorAll('.bc-planner--volume-legend b')].map(text);
      return { label: text(e.querySelector('.bc-planner--label')), hint: parts.length > 1 ? parts.join(' ') : parts.join(' ') + ' 0', value: text(e.querySelector('.bc-planner--volume-total')), alarm: false };
    });
    const alarms = [...o.querySelectorAll('.bc-planner--card .bc-planner--result')].map((e) => ({
      label: text(e.querySelector('.bc-planner--label')), hint: text(e.querySelector('.bc-planner--hint')), value: text(e.querySelector('.bc-planner--value')), alarm: !!e.querySelector('.bc-planner--value.bc-planner--alarm'),
    }));
    const rows = [...gases, ...alarms];
    const oxygenBlock = o.querySelector('.bc-planner--volume.bc-planner--oxygen');
    const oxygen = oxygenBlock ? { textContent: text(oxygenBlock.querySelector('.bc-planner--volume-total')) + ' ' + text(oxygenBlock.querySelector('.bc-planner--volume-legend b')) } : null;
    const tile = o.querySelector('.bc-planner--tile-value');
    return {
      title: tile ? text(tile) : '',
      error: o.querySelector('p.bc-planner--error') ? text(o.querySelector('p.bc-planner--error')) : '',
      failed: [...o.querySelectorAll('p.bc-planner--note')].map(text).includes(${q(T('plan.failed'))}),
      noStop: !!o.querySelector('.bc-planner--no-stop'),
      // The table lists every row of the dive (task 2026-11-12-34): its deco stops are the
      // rows marked "–"; columns: kind, stop, start, duration, end, gas.
      stops: [...o.querySelectorAll('table tbody tr')]
        .map((tr) => [...tr.children].map(text))
        .filter((cells) => cells[0] === '–')
        .map((cells) => [cells[1], cells[3], cells[4], cells[5], cells[2]]),
      rows,
      oxygen: oxygen ? text(oxygen) : '',
      helpers: [...r.querySelectorAll('.bc-planner--gas .bc-planner--helper')].map(text),
      saveDisabled: !!r.closest('.page')?.querySelector('.navbar .right a.disabled'),
      // Oxygen and helium are dropdowns: their error shows on the select field.
      invalid: [...r.querySelectorAll('.bc-text-field--field.bc-text-field--invalid label, .bc-select-field--invalid .bc-select-field--label')].map(text),
    };
  })()`);

// --- display rules, written again here --------------------------------------------
const number = (s) => Number(String(s).replace(/,/g, '').match(/-?\d+(\.\d+)?/)[0]);
const numbers = (s) => [...String(s).replace(/,/g, '').matchAll(/-?\d+(\.\d+)?/g)].map((m) => Number(m[0]));
const minutes = (s) => Math.floor((s + 30) / 60);
const depthShown = (mm, sys) => Math.round(sys === 'metric' ? mm / 1000 : mm / MM_PER_FT);
const volumeShown = (ml, sys) => Math.round(sys === 'metric' ? ml / 1000 : ml / ML_PER_CUFT);

/** Compares the screen with the core's answer to the request typed in (rebuilt here). */
async function check(name, sys, expected, { alarms } = {}) {
  await settle();
  const sent = await lastRequest();
  const request = { ...expected, when: sent.when };
  for (const key of Object.keys(expected)) same(`${name}: request ${key}`, sent[key], expected[key]);
  const ref = await planCore(request);
  const ui = await read();
  yes(`${name}: the core answered without error`, ref.error === '' && !ui.error && !ui.failed, `${ref.error} ${ui.error}`);
  same(`${name}: total time`, number(ui.title), minutes(ref.runtimeSeconds));
  // The table follows Subsurface's plan notes (task 2026-11-12-34, core/plannernotes.cpp):
  // the time shown advances by rounded minutes (line 404) and a row under 10 s after it
  // is skipped (line 244), so a stop shorter than a minute can merge into its neighbour.
  // Each stop of the core is matched, in order, with the table's row at its depth; one
  // that is not shown must be under a minute. A row's duration is its rounded end minus
  // the minutes already shown: within a minute of the stop's length, start + duration = end.
  let at = 0;
  let shown = 0;
  ref.stops.forEach((s, i) => {
    const depth = depthShown(s.depthMm, sys);
    const j = ui.stops.findIndex((r, k) => k >= at && number(r[0]) === depth);
    if (j < 0) {
      yes(`${name}: stop ${i + 1} (${depth}) not in the table: under a minute, merged by the notes' rounding`, s.durationSeconds < 60, `${s.durationSeconds} s`);
      return;
    }
    at = j + 1;
    shown++;
    const row = ui.stops[j];
    same(`${name}: stop ${i + 1} (${depth}) depth and end`, [number(row[0]), number(row[2])], [depth, minutes(s.runtimeSeconds)]);
    same(`${name}: stop ${i + 1} start + duration = end`, number(row[4]) + number(row[1]), number(row[2]));
    yes(`${name}: stop ${i + 1} duration within the rounding of Subsurface's notes`, Math.abs(number(row[1]) * 60 - s.durationSeconds) < 90, `${row[1]} min for ${s.durationSeconds} s`);
    same(`${name}: stop ${i + 1} gas`, row[3], ui.rows[s.cylinder]?.label);
  });
  same(`${name}: every stop row of the table is a stop of the core`, ui.stops.length, shown);
  ref.cylinders.forEach((c, i) => {
    const row = ui.rows[i];
    const [used, reserve] = numbers(row?.hint ?? '');
    same(`${name}: gas ${i + 1} used, reserve, total`, [used, reserve, number(row?.value ?? '')], [volumeShown(c.gasUsedMl, sys), volumeShown(c.reserveMl, sys), volumeShown(c.gasUsedMl + c.reserveMl, sys)]);
  });
  same(`${name}: CNS and OTU`, numbers(ui.oxygen), [ref.cns, ref.otu]);
  if (alarms) {
    ref.cylinders.forEach((c, i) => yes(`${name}: gas ${i + 1} is in the normal colour`, !ui.rows[i].alarm, JSON.stringify(ui.rows[i])));
  }
  return { ref, ui, sent };
}

// --- units: through the Settings screen --------------------------------------------
async function useUnits(sys) {
  const want = sys === 'metric' ? 'm' : 'ft';
  const prefs = await core('getPrefs');
  if (prefs.length === want && prefs.volume === (sys === 'metric' ? 'l' : 'cuft') && prefs.pressure === (sys === 'metric' ? 'bar' : 'psi')) return;
  // The unit system is on the Units subpage of Réglages (task 2026-11-13-111).
  await go('/settings/units');
  await sleep(600);
  await click('[role=radio]', T(`settings.unitSystem.${sys}`));
  await sleep(500);
  const after = await core('getPrefs');
  yes(`units: ${sys}`, after.length === want, JSON.stringify(after));
}

async function openNew() {
  // The router ignores a navigation to the page it is on, and one made during a transition: leave
  // first, and try again if the planner does not show.
  for (let attempt = 1; ; attempt++) {
    await go('/tools/');
    await sleep(700);
    await go('/plan/new');
    try {
      await p.waitFor(`!!__od.root()?.querySelector('.bc-planner--outcome')`, 'the planner', 8000);
      break;
    } catch (e) {
      if (attempt >= 3) throw e;
    }
  }
  await settle();
}

// --- state to restore ----------------------------------------------------------------
const startPlans = (await core('listPlans')).map((x) => x.id);
// The record the app keeps of the settings changed, in the system's preferences (lib/device-store.js).
const startLocal = await p.eval(`window.Capacitor.Plugins.Preferences.get({ key: 'bc.corePrefs' }).then((r) => r.value)`);
const startPrefs = await core('getPrefs');
const startSetup = await core('plannerSetup');
console.log(`start: ${startPlans.length} plans, units ${startPrefs.length}/${startPrefs.pressure}/${startPrefs.volume}`);

const air = (extra = {}) => ({ o2Permille: 209, hePermille: 0, ...extra });
let created = [];

async function run() {
  // 1. A new dive, one level, metric ---------------------------------------------------
  await useUnits('metric');
  await openNew();
  const sac = (await lastRequest()).bottomSacMlMin;
  const base = { salinity: 10300, surfacePressureMbar: 1013, decoModel: 0, gfLow: 30, gfHigh: 75, vpmbConservatism: 3, bottomSacMlMin: sac };
  await type(T('plan.depth'), 0, '30');
  await type(T('plan.duration'), 0, '20');
  await check('1 one level, metric', 'metric', { ...base, levels: [{ depthMm: 30000, durationSeconds: 1200 }], cylinders: [air()] });

  // 2. Several levels -------------------------------------------------------------------
  await click('button.bc-planner--add', T('plan.addLevel'));
  await type(T('plan.depth'), 1, '20');
  await type(T('plan.duration'), 1, '12');
  await click('button.bc-planner--add', T('plan.addLevel'));
  await type(T('plan.depth'), 2, '10');
  await type(T('plan.duration'), 2, '8');
  await check('2 three levels', 'metric', {
    ...base,
    levels: [{ depthMm: 30000, durationSeconds: 1200 }, { depthMm: 20000, durationSeconds: 720 }, { depthMm: 10000, durationSeconds: 480 }],
    cylinders: [air()],
  });

  // 3. Several gases with switches --------------------------------------------------------
  await openNew();
  await type(T('plan.depth'), 0, '45');
  await type(T('plan.duration'), 0, '25');
  await choose(T('plan.oxygenPercent'), 0, '21');
  await choose(T('plan.heliumPercent'), 0, '35');
  await click('button.bc-planner--add', T('plan.addGas'));
  await click('button.bc-planner--add', T('plan.addGas'));
  const three = await check('3 three gases, 21/35 EAN50 O2', 'metric', {
    ...base,
    levels: [{ depthMm: 45000, durationSeconds: 1500 }],
    cylinders: [{ o2Permille: 210, hePermille: 350 }, { o2Permille: 500, hePermille: 0 }, { o2Permille: 1000, hePermille: 0 }],
  });
  yes('3 gas switches: the screen names the switch depths', three.ui.helpers.some((h) => h.includes('switch at 21 m')) && three.ui.helpers.some((h) => h.includes('switch at 6 m')), JSON.stringify(three.ui.helpers));
  yes('3 gas switches: the stops change gas', three.ref.stops.some((s) => s.gasChange && s.cylinder === 1) && three.ref.stops.some((s) => s.gasChange && s.cylinder === 2), 'no switch in the reference');

  // 4. A plan from a logbook dive ----------------------------------------------------------
  const dives = await core('listLoadedDives');
  const dive = dives.filter((d) => d.maxDepthMm > 12000 && d.durationSeconds > 1200).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  await go(`/plan/${dive.id}`);
  await p.waitFor(`!!__od.root()?.querySelector('.bc-planner--outcome .bc-planner--card')`, 'the plan from a dive');
  await settle();
  const fromDive = await lastRequest();
  same('4 from a dive: the request names the dive', [fromDive.sourceDiveId, fromDive.levels], [dive.id, undefined]);
  const uiDive = await read();
  const refDive = await planCore(fromDive);
  same('4 from a dive: total time', number(uiDive.title), minutes(refDive.runtimeSeconds));
  same('4 from a dive: number of stops', uiDive.stops.length, refDive.stops.length);
  yes('4 from a dive: the dive\'s own profile is the reference (max depth)', Math.abs(refDive.maxDepthMm - dive.maxDepthMm) <= 3000, `${refDive.maxDepthMm} vs ${dive.maxDepthMm}`);
  yes('4 from a dive: the date and level fields are not offered', !(await p.eval(`__od.field(${q(T('plan.duration'))}, 0)`)), 'level fields present');

  // 5. Bühlmann, VPM-B, the plan\'s own gradient factors ------------------------------------------
  await openNew();
  await type(T('plan.depth'), 0, '40');
  await type(T('plan.duration'), 0, '30');
  await click('button.bc-planner--accordion');
  await sleep(300);
  const gfBefore = (await core('getPrefs')).gfHigh;
  await type(T('settings.deco.gfLow'), 0, '40');
  await type(T('settings.deco.gfHigh'), 0, '85');
  await check('5a Bühlmann with its own GF 40/85', 'metric', { ...base, gfLow: 40, gfHigh: 85, levels: [{ depthMm: 40000, durationSeconds: 1800 }], cylinders: [air()] });
  same('5a the settings of the logbook are not changed', (await core('getPrefs')).gfHigh, gfBefore);
  await choose(T('plan.decoModel'), 0, 'vpmb');
  await choose(T('settings.deco.vpmbConservatism'), 0, '2');
  await check('5b VPM-B +2', 'metric', { ...base, decoModel: 1, vpmbConservatism: 2, gfLow: 40, gfHigh: 85, levels: [{ depthMm: 40000, durationSeconds: 1800 }], cylinders: [air()] });

  // 6. Water type and altitude -----------------------------------------------------------------
  await openNew();
  await type(T('plan.depth'), 0, '35');
  await type(T('plan.duration'), 0, '25');
  await choose(T('plan.waterType'), 0, 'fresh');
  await type(T('plan.altitude'), 0, '1500', 5);
  await check('6 fresh water, 1500 m', 'metric', {
    ...base,
    salinity: 10000,
    surfacePressureMbar: Math.round(1013 * Math.exp(-1500000 / 7800000)),
    levels: [{ depthMm: 35000, durationSeconds: 1500 }],
    cylinders: [air()],
  });

  // 7. Imperial -------------------------------------------------------------------------------------
  await useUnits('imperial');
  await openNew();
  await type(T('plan.depth'), 0, '100');
  await type(T('plan.duration'), 0, '25');
  await click('button.bc-planner--add', T('plan.addGas'));
  const imp = await check('7 imperial: 100 ft, air + EAN50', 'imperial', {
    ...base,
    levels: [{ depthMm: 30480, durationSeconds: 1500 }],
    cylinders: [air(), { o2Permille: 500, hePermille: 0 }],
  });
  yes('7 imperial: depths in feet on the screen', imp.ui.helpers.some((h) => / ft/.test(h)), JSON.stringify(imp.ui.helpers));
  await type(T('plan.altitude'), 0, '5000', 10);
  await check('7 imperial: 5000 ft altitude', 'imperial', {
    ...base,
    surfacePressureMbar: Math.round(1013 * Math.exp(-(5000 * MM_PER_FT) / 7800000)),
    levels: [{ depthMm: 30480, durationSeconds: 1500 }],
    cylinders: [air(), { o2Permille: 500, hePermille: 0 }],
  });

  // 9. The bottom gas MOD alarm ---------------------------------------------------------------------------
  await useUnits('metric');
  await openNew();
  await type(T('plan.depth'), 0, '45');
  await type(T('plan.duration'), 0, '20');
  await choose(T('plan.oxygenPercent'), 0, '36');
  const mod = await check('9a EAN36 at 45 m', 'metric', { ...base, levels: [{ depthMm: 45000, durationSeconds: 1200 }], cylinders: [{ o2Permille: 360, hePermille: 0 }] });
  const modRow = mod.ui.rows.find((r) => r.label === T('plan.modTitle'));
  const modMm = mod.ref.cylinders[0].bottomModMm;
  yes('9a the MOD alarm is shown, in the alarm colour, with the usable depth', modRow?.alarm && number(modRow.value) === depthShown(modMm, 'metric') && modRow.hint.includes(`${depthShown(modMm, 'metric')} m`), JSON.stringify(modRow));
  await type(T('plan.depth'), 0, '25');
  const noMod = await check('9b EAN36 at 25 m', 'metric', { ...base, levels: [{ depthMm: 25000, durationSeconds: 1200 }], cylinders: [{ o2Permille: 360, hePermille: 0 }] });
  yes('9b no MOD alarm above the MOD', !noMod.ui.rows.some((r) => r.label === T('plan.modTitle')), JSON.stringify(noMod.ui.rows.map((r) => r.label)));
  const atMod = Math.floor(modMm / 1000);
  await type(T('plan.depth'), 0, String(atMod));
  await settle();
  yes('9c no MOD alarm at the MOD itself', !(await read()).rows.some((r) => r.label === T('plan.modTitle')), `depth ${atMod} m, MOD ${modMm} mm`);

  // 10. Planner settings: last stop, ascent rate, reserve factor ---------------------------------------------
  // Set through the core's preferences, as the Settings screen does (setPrefs); the planner reads them again.
  const setPlanner = async (changes) => {
    await core('setPrefs', { changes });
    await go('/settings/planner');
    await sleep(500);
  };
  const deco40 = { ...base, levels: [{ depthMm: 40000, durationSeconds: 1800 }], cylinders: [air(), { o2Permille: 500, hePermille: 0 }] };
  const show = async (label) => {
    await openNew();
    await type(T('plan.depth'), 0, '40');
    await type(T('plan.duration'), 0, '30');
    await click('button.bc-planner--add', T('plan.addGas'));
    return check(label, 'metric', deco40);
  };
  const before = await show('10a default planner settings');
  await setPlanner({ lastStop6m: true });
  const last6 = await show('10b last stop at 6 m');
  yes('10b the last stop is at 6 m', last6.ref.stops[last6.ref.stops.length - 1].depthMm === 6000 && before.ref.stops[before.ref.stops.length - 1].depthMm === 3000, `${last6.ref.stops.at(-1)?.depthMm} / ${before.ref.stops.at(-1)?.depthMm}`);
  await setPlanner({ lastStop6m: false, ascent75MmMin: 18000, ascent50MmMin: 18000, ascentStopsMmMin: 18000, ascentLast6mMmMin: 18000 });
  const fast = await show('10c ascent at 18 m/min');
  yes('10c a faster ascent changes the plan', fast.ref.runtimeSeconds !== before.ref.runtimeSeconds, `${fast.ref.runtimeSeconds} vs ${before.ref.runtimeSeconds}`);
  await setPlanner({ ascent75MmMin: 9000, ascent50MmMin: 9000, ascentStopsMmMin: 9000, ascentLast6mMmMin: 9000, sacFactor: 300 });
  const stress = await show('10d reserve factor 3.0');
  yes('10d a larger factor under stress asks for a larger reserve', stress.ref.cylinders[0].reserveMl > before.ref.cylinders[0].reserveMl, `${stress.ref.cylinders[0].reserveMl} vs ${before.ref.cylinders[0].reserveMl}`);
  await setPlanner({
    lastStop6m: startSetup.lastStop6m,
    ascent75MmMin: startSetup.ascent75MmMin,
    ascent50MmMin: startSetup.ascent50MmMin,
    ascentStopsMmMin: startSetup.ascentStopsMmMin,
    ascentLast6mMmMin: startSetup.ascentLast6mMmMin,
    sacFactor: startSetup.sacFactor,
  });

  // 11. A refused plan and an error plan -------------------------------------------------------------------------
  await openNew();
  await type(T('plan.depth'), 0, '400');
  let r = await read();
  yes('11a a depth of 400 m is refused in the field', r.invalid.includes(T('plan.depth')) && r.saveDisabled, JSON.stringify({ invalid: r.invalid, save: r.saveDisabled }));
  await type(T('plan.depth'), 0, '30');
  await choose(T('plan.oxygenPercent'), 0, '80');
  await choose(T('plan.heliumPercent'), 0, '40');
  r = await read();
  yes('11b oxygen + helium above 100 % is refused', r.invalid.includes(T('plan.oxygenPercent')) && r.saveDisabled, JSON.stringify(r.invalid));
  await openNew();
  await type(T('plan.depth'), 0, '30');
  await type(T('plan.duration'), 0, '300');
  await click('button.bc-planner--add', T('plan.addLevel'));
  await type(T('plan.duration'), 1, '120');
  await settle();
  r = await read();
  yes('11c a plan the core refuses (over 6 h) says it could not be calculated, and cannot be saved', r.failed && r.saveDisabled, JSON.stringify({ failed: r.failed, save: r.saveDisabled }));
  const refused = await core('planDive', { request: (await lastRequest()) }).then(() => 'planned', (e) => String(e.message ?? e));
  yes('11c the core refuses it (BAD_REQUEST)', /BAD_REQUEST/.test(refused), refused);
  // The planner errors of the core (TIMEOUT, INAPPROPRIATE_GAS, ...) belong to modes the app does not offer
  // (closed circuit, recreational): not reachable here.

  // 12. Saving, reopening after a reload, duplicating, sharing, deleting ---------------------------------------------
  await useUnits('metric');
  await openNew();
  await type(T('plan.depth'), 0, '45');
  await type(T('plan.duration'), 0, '25');
  await choose(T('plan.oxygenPercent'), 0, '21');
  await choose(T('plan.heliumPercent'), 0, '35');
  await click('button.bc-planner--add', T('plan.addGas'));
  await click('button.bc-planner--add', T('plan.addGas'));
  const saved = await check('12 the plan to save', 'metric', {
    ...base,
    levels: [{ depthMm: 45000, durationSeconds: 1500 }],
    cylinders: [{ o2Permille: 210, hePermille: 350 }, { o2Permille: 500, hePermille: 0 }, { o2Permille: 1000, hePermille: 0 }],
  }, { alarms: true });
  yes('12 the save is allowed', !(await read()).saveDisabled);
  const accountNow = await accountState();
  if (accountNow.cloud || accountNow.session) throw new Error('signed in to an account: no save');
  await click('.page-current .navbar .right a, .navbar .right a', T('plan.save'));
  // "Save" asks for a title first (task 2026-11-12-38): keep the proposed one.
  await click('.bc-plan-title-dialog button', T('plan.save'));
  // Saving stays on the planner and says so (2 December 2026); the list is then opened to check the plan.
  await p.waitFor(`[...document.querySelectorAll('.toast')].some((e) => e.textContent.includes(${JSON.stringify(T('plan.saved'))}))`, 'the « plan saved » snackbar');
  yes('12 saving stays on the planner', await p.eval(`!!document.querySelector('.page-current.bc-planner')`));
  // The leave guard marks a page with unsaved changes `no-swipeback`: right after saving, there is nothing to lose.
  yes('12 saved: the planner has no unsaved changes', await p.eval(`!document.querySelector('.page-current.bc-planner').classList.contains('no-swipeback')`));
  await p.eval(`(document.querySelector('.view-main').f7View.router.navigate('/plans/'), 0)`);
  await p.waitFor(`__od.visible('.list .bc-plans--row').length >= 1`, 'the list of plans');
  let plans = await core('listPlans');
  created = plans.map((x) => x.id).filter((id) => !startPlans.includes(id));
  same('12 saved: one new plan in the list', created.length, 1);
  const stored = plans.find((x) => x.id === created[0]);
  same('12 saved: depth and duration', [stored.maxDepthMm, minutes(stored.durationSeconds)], [saved.ref.maxDepthMm, minutes(saved.ref.runtimeSeconds)]);
  same('12 saved: the gases', stored.gases.map((g) => [g.o2Permille, g.hePermille]), [[210, 350], [500, 0], [1000, 0]]);
  const rowText = await p.eval(`__od.visible('.list .bc-plans--row')[0]?.textContent.replace(/\\s+/g, ' ')`);
  yes('12 the list shows the plan', /45/.test(rowText ?? '') , rowText);

  // reopen after an app reload
  await p.send('Page.reload').catch(() => {});
  await sleep(500);
  await p.waitFor(`document.readyState === 'complete' && !!window.Capacitor`, 'the reload', 60000);
  await sleep(2500);
  await inject();
  await p.waitFor(`!!document.querySelector('.view-main')?.f7View`, 'the app view', 60000);
  await p.waitFor(`Capacitor.Plugins.BenthicCore.listLoadedDives({}).then((r) => !!r?.json && JSON.parse(r.json).length > 0)`, 'the logbook after the reload', 90000);
  const afterReload = await core('getPrefs');
  if (afterReload.length !== 'm') console.log(`note: after the reload the units are ${afterReload.unitSystem} ${afterReload.length}/${afterReload.pressure}/${afterReload.volume}, not the metric chosen before`);
  await useUnits('metric');
  await go('/plans/');
  await p.waitFor(`__od.visible('.list .bc-plans--row').length >= 1`, 'the plans after the reload');
  // The settings of the moment do not change a saved plan.
  const setupBeforeReopen = await core('plannerSetup');
  await core('setPrefs', { changes: { descentMmMin: 3000, reserveMbar: 100000 } });
  await click('.list .bc-plans--row a.bc-plans--open');
  await p.waitFor(`!!__od.root()?.querySelector('.bc-planner--outcome .bc-planner--card')`, 'the reopened plan');
  await settle();
  const reopened = await read();
  same('12 reopened after a reload: fields', await p.eval(`[__od.shown(${q(T('plan.depth'))}, 0), __od.shown(${q(T('plan.duration'))}, 0), __od.shown(${q(T('plan.oxygenPercent'))}, 1)]`), ['45', '25', '50']);
  same('12 reopened after a reload: the same result', [number(reopened.title), reopened.stops.length, reopened.oxygen], [minutes(saved.ref.runtimeSeconds), saved.ref.stops.length, saved.ui.oxygen]);
  same('12 reopened: the alarm is the same', reopened.rows.map((x) => x.alarm), saved.ui.rows.map((x) => x.alarm));
  await core('setPrefs', { changes: { descentMmMin: setupBeforeReopen.descentMmMin, reserveMbar: setupBeforeReopen.reserveMbar } });

  // « Enregistrer » of the leave dialog saves, then leaves the planner (the toolbar's stays on it: step 12 above).
  const leaveSaving = async (depth) => {
    await type(T('plan.depth'), 0, depth);
    await settle();
    await click('.page-current .navbar .left a');
    await click('.bc-leave-guard--dialog button', T('leave.save'));
    await p.waitFor(`!document.querySelector('.page-current.bc-planner')`, 'the planner left after « Enregistrer » of the leave dialog');
  };
  await leaveSaving('46');
  // Replacing a plan gives it a new id: the one plan there is, not the id of before.
  const afterDialog = await core('listPlans');
  same('12 leave dialog: saved, the same plan replaced', [afterDialog[0]?.maxDepthMm, afterDialog.length], [46000, plans.length]);
  await go('/plans/');
  await p.waitFor(`__od.visible('.list .bc-plans--row').length >= 1`, 'the plans');
  await click('.list .bc-plans--row a.bc-plans--open');
  await p.waitFor(`!!__od.root()?.querySelector('.bc-planner--outcome .bc-planner--card')`, 'the plan reopened');
  await settle();
  await leaveSaving('45');
  same('12 leave dialog: back to 45 m', (await core('listPlans'))[0]?.maxDepthMm, 45000);

  // duplicate, share, delete from the list
  await go('/plans/');
  await p.waitFor(`__od.visible('.list .bc-plans--row').length >= 1`, 'the plans');
  await click('.list .bc-plans--row .bc-plans--more');
  await click('.popover .item-link, .popover a, .popover button, .popover li', T('plans.duplicate'));
  await p.waitFor(`__od.visible('.list .bc-plans--row').length === 2`, 'the duplicate');
  plans = await core('listPlans');
  created = plans.map((x) => x.id).filter((id) => !startPlans.includes(id));
  same('12 duplicated: two plans, same depth and gases', [created.length, plans.filter((x) => created.includes(x.id)).every((x) => x.maxDepthMm === stored.maxDepthMm)], [2, true]);
  await click('.list .bc-plans--row .bc-plans--more');
  await click('.popover .item-link, .popover a, .popover button, .popover li', T('plans.share'));
  await p.waitFor(`__od.visible('.bc-share-sheet').length > 0 || __od.visible('.sheet-modal').length > 0`, 'the share sheet');
  yes('12 the share sheet opens with both choices', (await p.eval(`__od.visible('.bc-share-sheet .bc-share-sheet--row').length`)) === 2);
  await click('.bc-share-sheet .bc-share-sheet--row .bc-share-sheet--headline', T('plan.shareSummary'));
  await sleep(2500);
  const focus = adb(['shell', 'dumpsys window | grep -E "mCurrentFocus|mFocusedApp"']);
  yes('12 the system share sheet opens', /Chooser|Resolver|sharesheet|intentresolver/i.test(focus), focus.trim().slice(0, 200));
  adb(['shell', 'input', 'keyevent', 'KEYCODE_BACK']);
  await sleep(1200);

  for (let i = 0; i < 2; i++) {
    await go('/plans/');
    await p.waitFor(`__od.visible('.list .bc-plans--row').length >= 1`, 'the plans to delete');
    await click('.list .bc-plans--row .bc-plans--more');
    await click('.popover .item-link, .popover a, .popover button, .popover li', T('plans.delete'));
    await click('.dialog-button', T('plans.delete'));
    await sleep(1500);
  }
  plans = await core('listPlans');
  same('12 deleted: back to the plans there were', plans.map((x) => x.id).sort(), [...startPlans].sort());
  created = [];
}

/** Deletes, through the plans screen, every plan that was not there at the start. */
async function deleteLeftovers() {
  for (let guard = 0; guard < 6; guard++) {
    const left = (await core('listPlans')).map((x) => x.id).filter((id) => !startPlans.includes(id));
    if (!left.length) return 0;
    // A sheet or a menu left open by an aborted scenario would hide the list.
    if (await p.eval(`!!document.querySelector('.sheet-modal.modal-in, .popover.modal-in, .dialog.modal-in')`)) {
      adb(['shell', 'input', 'keyevent', 'KEYCODE_BACK']);
      await sleep(1200);
    }
    await go('/tools/');
    await sleep(600);
    await go('/plans/');
    await p.waitFor(`__od.visible('.list .bc-plans--row').length >= 1`, 'the plans to delete');
    await click('.list .bc-plans--row .bc-plans--more');
    await click('.popover .item-link', T('plans.delete'));
    await click('.dialog-button', T('plans.delete'));
    await sleep(2500);
  }
  return (await core('listPlans')).filter((x) => !startPlans.includes(x.id)).length;
}

try {
  await run();
} catch (e) {
  record('scenario aborted', false, e.stack ?? e.message);
} finally {
  // Every plan created is deleted; the settings are put back.
  try {
    const left = await deleteLeftovers();
    record('cleanup: no plan left behind', left === 0, `${left} left`);
    await core('setPrefs', {
      changes: { lastStop6m: startSetup.lastStop6m, ascent75MmMin: startSetup.ascent75MmMin, ascent50MmMin: startSetup.ascent50MmMin, ascentStopsMmMin: startSetup.ascentStopsMmMin, ascentLast6mMmMin: startSetup.ascentLast6mMmMin, sacFactor: startSetup.sacFactor, descentMmMin: startSetup.descentMmMin, reserveMbar: startSetup.reserveMbar },
    });
    // Units back as they were: in the core, and in the record the app keeps of the changes (the Settings
    // screen writes both; it has no way to choose back a personalised set in one tap).
    const units = Object.fromEntries(['length', 'pressure', 'volume', 'weight', 'temperature', 'unitSystem'].map((k) => [k, startPrefs[k]]));
    await core('setPrefs', { changes: units });
    if (startLocal !== null) await p.eval(`window.Capacitor.Plugins.Preferences.set({ key: 'bc.corePrefs', value: ${q(startLocal)} }).then(() => 1)`);
    const end = await core('getPrefs');
    record('cleanup: the units are back', ['length', 'pressure', 'volume', 'weight', 'temperature'].every((k) => end[k] === startPrefs[k]), JSON.stringify(end));
    await go('/');
  } catch (e) {
    console.log('cleanup problem:', e.message);
  }
  const failed = results.filter((x) => !x.ok);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
  p.close();
  process.exit(failed.length ? 1 : 0);
}
