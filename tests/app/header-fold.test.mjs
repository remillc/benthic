// The phone's folding header is driven by a threshold of the scroll, not by the scroll itself (Christian, 17 December 2026):
// two states, two thresholds around half of the fold distance, a spring between them (app/src/lib/header-fold.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { FOLD_GAP, foldThresholds, nextFolded, stepSpring, ANDROID_SPRING, IOS_SPRING } from '../../app/src/lib/header-fold.js';

const T = 120;

test('the fold threshold is half of the fold distance, the unfold one 20 px above it', () => {
  assert.equal(FOLD_GAP, 20);
  assert.deepEqual(foldThresholds(T), { fold: 60, unfold: 40 });
  // A short fold distance never puts the unfold threshold above the top.
  assert.deepEqual(foldThresholds(30), { fold: 15, unfold: 0 });
});

test('below the threshold the header stays unfolded, past it it folds', () => {
  for (const s of [0, 10, 40, 59, 60]) assert.equal(nextFolded(false, s, T), false, `scroll ${s}`);
  for (const s of [61, 100, 500]) assert.equal(nextFolded(false, s, T), true, `scroll ${s}`);
});

test('scrolling back up unfolds it only under the lower threshold', () => {
  for (const s of [500, 61, 60, 50, 40]) assert.equal(nextFolded(true, s, T), true, `scroll ${s}`);
  for (const s of [39, 10, 0]) assert.equal(nextFolded(true, s, T), false, `scroll ${s}`);
});

test('a scroll stopped between the two thresholds keeps the state it has', () => {
  for (const s of [41, 50, 59]) {
    assert.equal(nextFolded(false, s, T), false);
    assert.equal(nextFolded(true, s, T), true);
  }
});

test('the top of the list is always unfolded', () => {
  assert.equal(nextFolded(true, 0, 30), false);
});

/** Frames of 1/60 s until the spring settles; returns the time and the farthest point reached. */
function run(spring, from, to) {
  const state = { p: from, v: 0 };
  let t = 0;
  let far = from;
  while (!stepSpring(state, to, 1 / 60, spring) && t < 3) {
    t += 1 / 60;
    far = to > from ? Math.max(far, state.p) : Math.min(far, state.p);
  }
  return { state, t, far };
}

test('the fold reaches its end by itself, in under half a second, on both springs', () => {
  for (const spring of [ANDROID_SPRING, IOS_SPRING]) {
    const fold = run(spring, 0, 1);
    assert.deepEqual(fold.state, { p: 1, v: 0 });
    assert.ok(fold.t > 0.15 && fold.t < 0.5, `fold in ${fold.t.toFixed(3)} s`);
    const unfold = run(spring, 1, 0);
    assert.deepEqual(unfold.state, { p: 0, v: 0 });
  }
});

test('Android uses the Expressive spatial-default spring (a small bounce); iPhone never passes its end', () => {
  assert.deepEqual(ANDROID_SPRING, { stiffness: 380, damping: 0.8 });
  assert.equal(IOS_SPRING.damping, 1);
  const android = run(ANDROID_SPRING, 0, 1).far;
  assert.ok(android > 1 && android < 1.03, `Android overshoot ${android}`);
  assert.ok(run(IOS_SPRING, 0, 1).far <= 1);
});

test('a fold turned back halfway goes back from where it is, with no jump', () => {
  const state = { p: 0, v: 0 };
  for (let i = 0; i < 6; i++) stepSpring(state, 1, 1 / 60, ANDROID_SPRING);
  const mid = state.p;
  assert.ok(mid > 0.1 && mid < 0.9);
  stepSpring(state, 0, 1 / 60, ANDROID_SPRING);
  assert.ok(Math.abs(state.p - mid) < 0.1);
});

test('FoldingSearch takes its state from the thresholds and its `p` from the spring, not from the scroll', () => {
  const src = readFileSync(new URL('../../app/src/components/FoldingSearch.svelte', import.meta.url), 'utf8');
  assert.match(src, /want = nextFolded\(want, s, travel\)/);
  assert.match(src, /stepSpring\(motion, goal/);
  assert.doesNotMatch(src, /Math\.min\(1, s \/ travel\)/);
  // Reduced motion: no spring, the state at once.
  assert.match(src, /if \(fresh \|\| reduced\) \{\s*motion\.p = goal;/);
});
