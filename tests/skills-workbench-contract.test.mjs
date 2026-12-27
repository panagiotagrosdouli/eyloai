import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('EYLO Skills uses the canonical private workbench contract', () => {
  const workbench = read('pages/ProductWorkbench.jsx');
  const workspace = read('components/projects/ProjectDocumentWorkspace.jsx');
  const domain = read('lib/product-workbench.mjs');
  const registry = read('lib/product-registry.mjs');

  assert.match(registry, /"skills"/);
  assert.match(registry, /"Skills"/);
  assert.match(domain, /skills:\s*\{/);
  assert.match(domain, /\["current", "Current self-assessment \(0–5\)", "number"\]/);
  assert.match(domain, /\["target", "Target \(0–5\)", "number"\]/);
  assert.match(domain, /\["practice", "Practice log", "textarea"\]/);
  assert.match(domain, /tool === "skills"/);
  assert.match(workbench, /Object\\.hasOwn\\(WORKBENCH_TOOLS, tool\\)/);
  assert.match(workbench, /<ProjectDocumentWorkspace/);
  assert.match(workbench, /expectedUserId: ownerId/);
  assert.match(workspace, /ownerId=\{user\.id\}/);
  assert.match(workspace, /Project\.updateIfUnchanged\(id, write, project\.updated_date, ownerId\)/);
  assert.match(workspace, /focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/);
});
