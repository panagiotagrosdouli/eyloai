import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const landing = readFileSync(new URL('../src/pages/Landing.jsx', import.meta.url), 'utf8');

test('the retired EYLO + EYRA overview route is not exposed', () => {
  assert.equal(app.includes('EyloEyra'), false);
  assert.equal(app.includes('/eylo-eyra'), false);
  assert.equal(landing.includes('/eylo-eyra'), false);
});
