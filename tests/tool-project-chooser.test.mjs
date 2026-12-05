import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/pages/ProductTools.jsx', import.meta.url), 'utf8');

test('project tool chooser is keyed by account and requested project', () => {
  assert.match(source, /if \(!user\?\.id\) return/);
  assert.match(source, /key=\{JSON\.stringify\(\[user\.id, preferredProjectId\]\)\}/);
});

test('project chooser requests owner-scoped pages and exact deep links', () => {
  assert.ok(source.includes('Project.listPage("-updated_date", 100, 0, ownerId)'));
  assert.ok(source.includes('Project.listPage("-updated_date", 100, offset, ownerId)'));
  assert.ok(source.includes('Project.get(preferredProjectId, ownerId)'));
  assert.ok(source.includes('exact.id !== preferredProjectId'));
  assert.ok(source.includes('Load more projects'));
  assert.ok(source.includes('Retry project list'));
});
