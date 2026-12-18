import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/components/products/PersonalTools.jsx', import.meta.url), 'utf8');
test('personal tools reset private state when the account or tool changes', () => {
  assert.match(source, /if \(!user\?\.id\) return/);
  assert.match(source, /key=\{JSON\.stringify\(\[user\.id, tool\]\)\}/);
});
test('personal tool operations reject overlapping submissions synchronously', () => {
  assert.match(source, /if \(!alive\.current \|\| operation\.current\) return/);
  assert.match(source, /operation\.current = true;\s*setBusy\(true\)/);
  assert.match(source, /finally \{\s*operation\.current = false/);
});
test('business and developer project lists use validated session owner', () => {
  assert.match(source, /Project\.list\("-updated_date", 100, session\.user\.id\)/);
  assert.doesNotMatch(source, /Project\.list\("-updated_date", 1000\)/);
});
