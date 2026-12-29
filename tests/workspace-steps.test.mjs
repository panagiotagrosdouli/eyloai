import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RESEARCH_STEPS, filterToolGroups } from '../src/lib/tool-directory-search.mjs';
import { contextualToolPath } from '../src/lib/product-destinations.mjs';
import { DIRECTORY, toolHref } from '../src/lib/product-directory.mjs';

test('each research step leads to a registered tool and can be found by intent', () => {
  assert.deepEqual(RESEARCH_STEPS.map(([step]) => step), ['Discover', 'Understand', 'Organize', 'Decide', 'Plan']);
  const items = DIRECTORY.map(tool => ({ path: toolHref(tool) }));
  for (const [step, action, path] of RESEARCH_STEPS) {
    for (const query of [step, action]) {
      const results = filterToolGroups([{ section: 'Tools', items }], query);
      assert.ok(results.some(group => group.items.some(item => item.path === path)), query);
    }
  }
});

test('project decisions retain the active project and unscoped visits use the chooser', () => {
  const id = '123e4567-e89b-42d3-a456-426614174000';
  const path = RESEARCH_STEPS.find(([step]) => step === 'Decide')[2];
  assert.equal(contextualToolPath(path, '/projects/' + id + '/thesis'), '/projects/' + id + '/decisions');
  assert.equal(contextualToolPath(path, '/home'), '/tools/decisions');
});

test('the tool directory announces results and recovers from an empty search', () => {
  const directory = readFileSync(new URL('../src/pages/ProductTools.jsx', import.meta.url), 'utf8');
  assert.match(directory, /role="status"[^>]*>\{matches\.length\}/);
  assert.match(directory, /Show all tools/);
});
