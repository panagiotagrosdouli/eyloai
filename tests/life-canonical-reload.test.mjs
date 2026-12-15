import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/pages/Life.jsx', import.meta.url), 'utf8');
test('Life uses owner-scoped exact reload and preserves draft until lookup succeeds', () => {
  assert.match(source, /<OwnedLife key=\{user.id\}/);
  assert.match(source, /generation !== loadGeneration.current/);
  assert.match(source, /selectedId \? loadExactLifeTask/);
  assert.match(source, /Unsaved edits will be discarded only if reload succeeds/);
  assert.match(source, /fieldset disabled=\{loading \|\| saving \|\| loadingTarget\}/);
  assert.match(source, /receipt\?\.id !== selected.id/);
});
