import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appCopy } from '../src/lib/app-copy.mjs';

test('sign-in and home copy is Greek for Greek readers and unchanged for everyone else', () => {
  assert.equal(appCopy('el', 'Continue with password'), 'Σύνδεση');
  assert.equal(appCopy('el', '2 saved papers'), '2 άρθρα');
  assert.equal(appCopy('el', '20+ recent searches'), '20+ πρόσφατες');
  assert.equal(appCopy('el', '1 of 4 checked'), '1 από 4 ελεγμένα');
  assert.equal(appCopy('en', '2 saved papers'), '2 saved papers');
  assert.equal(appCopy('el', 'A project title of my own'), 'A project title of my own');
  assert.equal(appCopy('el', undefined), undefined);
});

test('every fixed text on sign-in, registration and home has a Greek version', () => {
  const missing = [];
  for (const file of ['pages/Login.jsx', 'pages/Register.jsx', 'components/AuthLayout.jsx', 'components/dashboard/EyraHome.jsx', 'components/dashboard/DayBoard.jsx', 'components/marketing/ProductIdentityRail.jsx']) {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    for (const [, , text] of source.matchAll(/copy\((['"])(.+?)\1\)/g)) if (appCopy('el', text) === text) missing.push(`${file}: ${text}`);
  }
  assert.deepEqual(missing, []);
});
