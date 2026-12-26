import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestInterestTools } from '../src/lib/adaptive-workspace.mjs';
import { DIRECTORY } from '../src/lib/product-directory.mjs';
test('empty or unknown interests do not fabricate suggestions', () => { for (const value of [null, '', 'unknown field']) assert.deepEqual(suggestInterestTools(value), []); });
test('multidisciplinary Greek and English interests return unique registered tools', () => { const items = suggestInterestTools('Ρομποτική, neuroscience'); assert.ok(items.some(x => x.slug === 'data-lab')); assert.ok(items.some(x => x.slug === 'literature-review')); assert.equal(new Set(items.map(x => x.slug)).size, items.length); assert.ok(items.every(x => DIRECTORY.includes(x))); });
