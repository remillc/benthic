// Leaving a form with unsaved changes (task 2026-12-29-689, mock-up android-planificateur-quitter): « Annuler » and « Quitter »
// only, « Quitter » the filled primary button (iOS keeps its alert's look); no form passes a save of its own to the dialog.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../../app/src/${path}`, import.meta.url), 'utf8');

test('the leave dialog offers « Annuler » and « Quitter », the filled primary button', () => {
  const guard = read('components/LeaveGuard.svelte');
  const actions = guard.slice(guard.indexOf('{#snippet actions()}'), guard.indexOf('{/snippet}', guard.indexOf('{#snippet actions()}')));
  assert.deepEqual([...actions.matchAll(/\{t\('([\w.]+)'\)\}<\/button>/g)].map((m) => m[1]), ['dialog.cancel', 'leave.discard']);
  assert.match(actions, /class=\{ios \? 'bc-leave-guard--discard' : 'bc-md3-dialog--filled'\} onclick=\{discard\}/);
  assert.doesNotMatch(guard, /leave\.stay|leave\.save|canStay|canSave/);
});

test('no form gives the leave dialog a save or a « Rester » switch', () => {
  for (const f of readdirSync(new URL('../../app/src/pages/', import.meta.url))) {
    const src = read(`pages/${f}`);
    for (const m of src.matchAll(/<LeaveGuard\b[^>]*\/>/g)) assert.doesNotMatch(m[0], /\bsave=|\{save\}|canSave|canStay/, f);
  }
});
