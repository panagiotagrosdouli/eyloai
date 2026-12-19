import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('public landing communicates beta scope and provider-dependent limitations', () => {
  const landing = readFileSync(new URL('../src/pages/Landing.jsx', import.meta.url), 'utf8');
  assert.match(landing, /EYLO Public Beta\./);
  assert.match(landing, /Features and provider availability vary/);
  assert.match(landing, /Read scope and limitations/);
});

test('EYRA limitation disclosure remains visible on public landing', () => {
  const landing = readFileSync(new URL('../src/pages/Landing.jsx', import.meta.url), 'utf8');
  assert.match(landing, /Does EYRA verify scientific conclusions\?/);
  assert.match(landing, /linked citation does not establish that a claim is correct/);
  assert.match(landing, /EYRA availability depends on the current\s+service configuration/);
});
