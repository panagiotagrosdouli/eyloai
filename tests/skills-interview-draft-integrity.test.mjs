import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorkbenchRecord, validateWorkbenchRecord, previewWorkbenchRecord } from '../src/lib/product-workbench.mjs';
const source = readFileSync(new URL('../src/pages/ProductWorkbench.jsx', import.meta.url), 'utf8');
test('skills are bounded self-assessments rather than verified scores', () => {
  const row = {...createWorkbenchRecord('skills'), title:'Practice', baseline:'2', current:'3', target:'5', practice:'One exercise'};
  assert.match(previewWorkbenchRecord('skills', row), /Self-reported change: 1 of 5/);
  for (const invalid of ['', '6', '-1', '2.5']) assert.throws(() => validateWorkbenchRecord('skills', {...row, current:invalid}));
  assert.match(source, /not a verified competency score/);
});
test('interview feedback and timing are bound to the current practice draft', () => {
  assert.match(source, /performance.now\(\) - start.current/);
  assert.match(source, /Stop the practice timer before applying/);
  assert.match(source, /key === 'question' \|\| key === 'role'/);
  assert.match(source, /feedbackOperation.current === request/);
  assert.match(source, /expectedUserId: ownerId/);
  assert.match(source, /current\(\) && !request.signal.aborted/);
  assert.match(source, /Send this practice goal, question and answer to EYRA/);
});
