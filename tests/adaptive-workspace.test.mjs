import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestInterestTools } from '../src/lib/adaptive-workspace.mjs';
import { DIRECTORY } from '../src/lib/product-directory.mjs';

test('empty or unknown interests do not fabricate suggestions', () => {
  for (const value of [null, '', 'unknown field']) assert.deepEqual(suggestInterestTools(value), []);
});

test('multidisciplinary Greek and English interests return unique registered tools', () => {
  const items = suggestInterestTools('Ρομποτική, neuroscience');
  assert.ok(items.some(item => item.slug === 'data-lab'));
  assert.ok(items.some(item => item.slug === 'literature-review'));
  assert.equal(new Set(items.map(item => item.slug)).size, items.length);
  assert.ok(items.every(item => DIRECTORY.includes(item)));
});
