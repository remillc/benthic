// Action sheets: the text shrinks 1 px at a time until every choice fits, never below MIN_SIZE (10 December 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitActions, MIN_SIZE } from '../../app/src/lib/actions-fit.js';

/** A sheet whose label needs `need` px at 1 px of text per px of width, in a row `room` px wide. */
function sheet(need, room, base = 18) {
  const props = new Map();
  const size = () => parseFloat(props.get('--f7-actions-button-font-size') ?? base);
  const text = { get scrollWidth() { return need * size() / base; }, clientWidth: room };
  const el = {
    style: { setProperty: (k, v) => props.set(k, v), removeProperty: (k) => props.delete(k) },
    querySelector: () => ({}),
    querySelectorAll: () => [text],
  };
  globalThis.getComputedStyle = () => ({ fontSize: `${base}px` });
  return { el, props, size };
}

test('a sheet that fits keeps the theme size', () => {
  const s = sheet(300, 340);
  fitActions(s.el);
  assert.equal(s.props.size, 0);
});

test('a label too long makes the sheet smaller until it fits', () => {
  const s = sheet(360, 340);
  fitActions(s.el);
  assert.equal(s.size(), 17);
});

test('never below the minimum size', () => {
  const s = sheet(600, 340);
  fitActions(s.el);
  assert.equal(s.size(), MIN_SIZE);
});
