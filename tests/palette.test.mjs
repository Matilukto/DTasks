import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE, nextColor, tagBg } from '../js/palette.js';
test('palette and nextColor', () => {
  assert.equal(PALETTE.length, 8);
  assert.equal(nextColor([]), '#7fb0ff');
  assert.equal(nextColor([{ color: '#7fb0ff' }, { color: '#ff8a80', deletedAt: 'x' }]), '#ff8a80');
  assert.equal(nextColor(PALETTE.map(color => ({ color }))), PALETTE[0]);
  assert.equal(tagBg('#34a26b'), 'rgba(52,162,107,0.18)');
});
