import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('Spaces project chooser remains owner-scoped, bounded and keyboard accessible', () => {
  const tools = read('pages/ProductTools.jsx');
  assert.match(tools, /aria-label=\{config\.title \+ ' project chooser'\}/);
  assert.match(tools, /Project\.listPage\("-updated_date", 100, 0, ownerId\)/);
  assert.match(tools, /Project\.get\(preferredProjectId, ownerId\)/);
  assert.match(tools, /Requested project unavailable/);
  assert.match(tools, /More projects could not be loaded\. Your selection is unchanged/);
  assert.match(tools, /Create project/);
  assert.match(tools, /focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/);
});
