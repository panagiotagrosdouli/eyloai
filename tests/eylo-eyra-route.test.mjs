import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const landing = readFileSync(new URL('../src/pages/Landing.jsx', import.meta.url), 'utf8');

test('the retired EYLO + EYRA overview route is not exposed', () => {
  assert.doesNotMatch(app, /EyloEyra/);
  assert.doesNotMatch(app, /path="\\/eylo-eyra"/);
  assert.doesNotMatch(landing, /to="\\/eylo-eyra"/);
});
