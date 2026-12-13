import test from 'node:test';
import assert from 'node:assert/strict';
import { keepReachable } from '../../app/src/lib/dialog-drag.js';

test('a moved dialog keeps its header within the window', () => {
  const rest = { left: 220, top: 90, width: 1000, head: 64 };
  const view = { width: 1440, height: 900 };
  assert.deepEqual(keepReachable({ x: 100, y: 50 }, rest, view), { x: 100, y: 50 });
  assert.deepEqual(keepReachable({ x: 5000, y: 5000 }, rest, view), { x: 1440 - 160 - 220, y: 900 - 64 - 90 });
  assert.deepEqual(keepReachable({ x: -5000, y: -5000 }, rest, view), { x: 160 - 1000 - 220, y: 40 - 90 });
  // A window so low that the dialog opens over the title bar's place: its own place stays allowed.
  assert.deepEqual(keepReachable({ x: 0, y: 0 }, { ...rest, top: 16 }, view), { x: 0, y: 24 - 24 });
});
