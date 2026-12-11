import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDoubleTap } from '../js/ui/doubletap.js';
test('double tap within 350ms, resets after', () => {
  const tap = createDoubleTap(350);
  assert.equal(tap(1000), false);
  assert.equal(tap(1300), true);
  assert.equal(tap(1400), false);
  assert.equal(tap(1800), false);
  assert.equal(tap(2100), true);
});
