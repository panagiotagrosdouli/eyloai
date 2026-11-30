import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('read-only EYRA schema preflight jobs do not persist checkout credentials', () => {
  const workflow = read('.github/workflows/eyra-schema-preflight.yml');
  assert.equal((workflow.match(/uses: actions\\/checkout@v4/g) || []).length, 2);
  assert.equal((workflow.match(/persist-credentials: false/g) || []).length, 2);
});

test('public production smoke does not persist checkout credentials', () => {
  const workflow = read('.github/workflows/public-production-smoke.yml');
  assert.match(workflow, /- uses: actions\\/checkout@v4\\n        with:\\n          persist-credentials: false/);
});
