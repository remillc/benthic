// Tips (task 2026-12-26-680): the rules of lib/tips.js over a store, their texts in every language, the captions they
// replace gone from every screen, the « Aide » settings and the planner's « Simplifier le profil ».
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createTips, KEYS, TIPS } from '../../app/src/lib/tips.js';
import { parseMarked } from '../../app/src/lib/marked-text.js';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const LANGS = ['fr', 'en', 'de', 'es', 'it', 'ja', 'ko', 'zh'];
const catalog = (l) => JSON.parse(read(`app/src/i18n/${l}.json`));

/** A device's store (lib/device-store.js): text by key. */
function store() {
  const m = new Map();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

test('never in the first session; from the second visit of its screen in a later session', () => {
  const s = store();
  const first = createTips(s);
  assert.equal(first.firstSession, true);
  first.visit('logbook');
  first.visit('logbook');
  assert.equal(first.canShow('multiSelect'), false, 'first session');
  const second = createTips(s);
  assert.equal(second.firstSession, false);
  assert.equal(second.visit('logbook'), 2, 'one visit per session: the first session counted once');
  assert.equal(second.canShow('multiSelect'), true);
  assert.equal(second.canShow('reminder'), false, 'its screen was never visited');
});

test('one tip per session; once closed it never comes back, unless « Revoir les astuces »', () => {
  const s = store();
  createTips(s).visit('dive');
  const t = createTips(s);
  t.visit('dive');
  t.visit('diveInfo');
  assert.equal(t.canShow('profileValues'), true);
  t.shown();
  assert.equal(t.canShow('greyFields'), false, 'never two in one session');
  t.markSeen('profileValues');
  assert.equal(createTips(s).canShow('profileValues'), false, 'seen');
  const later = createTips(s);
  later.reset();
  later.visit('dive');
  assert.equal(later.canShow('profileValues'), true, 'back after the reset');
  assert.equal(s.getItem(KEYS.seen), null);
});

test('the switch « Astuces » turns them all off; a feature not there (ready false) shows no tip', () => {
  const s = store();
  createTips(s).visit('diveEquipment');
  const t = createTips(s);
  t.visit('diveEquipment');
  assert.equal(t.canShow('kit', false), false);
  assert.equal(t.enabled(), true, 'on by default');
  t.setEnabled(false);
  assert.equal(t.canShow('kit'), false);
  assert.equal(s.getItem(KEYS.enabled), '0');
  t.setEnabled(true);
  assert.equal(t.canShow('kit'), true);
});

test('kept on this device only: bc.tips* keys, read and written through lib/device-store.js, never an account setting', () => {
  for (const key of Object.values(KEYS)) assert.match(key, /^bc\.tips/);
  const state = read('app/src/lib/tips.svelte.js');
  assert.match(state, /import \{ deviceStore \} from '\.\/device-store\.js'/);
  assert.doesNotMatch(read('app/src/lib/settings.svelte.js'), /tips/i);
  assert.doesNotMatch(read('app/src/lib/tips.js') + state, /localStorage/);
});

test('every tip has its texts in the 8 languages, its key words in [b]', () => {
  const keys = ['multiSelect', 'multiSelectIos', 'multiSelectDesktop', 'kit', 'kitDesktop', 'reminder', 'profileValues', 'profileValuesDesktop', 'greyFields', 'greyFieldsDesktop'];
  for (const l of LANGS) {
    const c = catalog(l);
    assert.ok(c.tips.label && c.tips.close, l);
    for (const k of keys) assert.ok(parseMarked(c.tips[k]).some((p) => p.type === 'b'), `${l} tips.${k}`);
    assert.ok(c.settings.groups.help && c.settings.tips.label && c.settings.tips.text && c.settings.tips.reset && c.settings.tips.resetText, l);
    assert.ok(c.plan.simplifyProfile && !c.plan.editProfile, l);
    assert.ok(c.maintenance.piece.noReminder && c.maintenance.piece.addReminder, l);
    // The permanent captions are gone.
    assert.equal(c.detail.fieldsHint ?? c.desktopDetail.fieldsHint ?? c.profile.hint ?? c.profile.hintHover, undefined, l);
  }
  assert.deepEqual(Object.keys(TIPS), ['multiSelect', 'kit', 'reminder', 'profileValues', 'greyFields']);
});

test('the bubble: dark blue, the X of 44 px labelled « Fermer l’astuce », a touch elsewhere closes it', () => {
  const bubble = read('app/src/components/TipBubble.svelte');
  assert.match(bubble, /role="status"/);
  assert.match(bubble, /aria-label=\{t\('tips\.close'\)\}/);
  assert.match(bubble, /\.bc-tip-bubble--close \{[^}]*width: 44px;\s*height: 44px;/);
  assert.match(bubble, /document\.addEventListener\('pointerdown', outside, true\)/);
  assert.match(read('app/src/theme.css'), /--bc-tip-background: #0B3157;/);
});

test('each tip is placed on its element, and using the feature marks it seen', () => {
  const logbook = read('app/src/pages/Logbook.svelte');
  assert.match(logbook, /function startSelection\(id\) \{\s*featureUsed\('multiSelect'\);/);
  assert.match(logbook, /<TipBubble id="multiSelect"/);
  const desk = read('app/src/pages/DesktopLogbook.svelte');
  assert.match(desk, /featureUsed\('multiSelect'\)/);
  assert.match(desk, /<TipBubble id="multiSelect" anchor=\{tipRow\} text=\{t\('tips\.multiSelectDesktop'\)\}/);
  const profile = read('app/src/components/DiveProfile.svelte');
  assert.match(profile, /featureUsed\('profileValues'\)/);
  assert.match(profile, /<TipBubble id="profileValues"/);
  assert.match(read('app/src/pages/DiveDetail.svelte'), /tip=\{!preview\}/);
  const fields = read('app/src/components/DesktopDiveFields.svelte');
  assert.match(fields, /featureUsed\('greyFields'\)/);
  const piece = read('app/src/pages/ProfilePiece.svelte');
  assert.match(piece, /<TipBubble id="reminder" anchor=\{addReminderButton\}/);
  assert.match(piece, /featureUsed\('reminder'\)/);
});

test('Réglages › Affichage › Aide: the switch and « Revoir les astuces », on the desktop under Affichage too', () => {
  const settings = read('app/src/pages/Settings.svelte');
  assert.match(settings, /id: 'help',\s*title: t\('settings\.groups\.help'\)/);
  assert.match(settings, /kind: 'switch', id: 'tips'/);
  assert.match(settings, /id: 'resetTips'/);
  assert.match(read('app/src/lib/desktop-settings.js'), /groups: \['display', 'textSize', 'profileDisplay', 'help'\]/);
});

test('the planner opened from a dive: « Simplifier le profil », its icon a profile of segments with dots', () => {
  const planner = read('app/src/pages/Planner.svelte');
  assert.match(planner, /class="bc-planner--edit-profile" onclick=\{simplify\}><svg class="bc-planner--simplify-icon"[^>]*><path d="M2 6h3l4 11h5l3-5h5"><\/path>(<circle[^>]*><\/circle>){3}<\/svg>\{t\('plan\.simplifyProfile'\)\}/);
  assert.doesNotMatch(planner + read('app/src/components/DesktopPlanner.svelte'), /plan\.editProfile/);
});
