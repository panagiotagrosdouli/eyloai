import test from 'node:test';
import assert from 'node:assert/strict';
import { PUBLIC_NAVIGATION_MESSAGES, publicNavigationMessage } from '../src/lib/public-navigation-messages.mjs';
test('draft navigation catalogs contain all English message keys', () => {
  const keys = Object.keys(PUBLIC_NAVIGATION_MESSAGES.en).sort();
  for (const catalog of Object.values(PUBLIC_NAVIGATION_MESSAGES)) {
    assert.deepEqual(Object.keys(catalog).sort(), keys);
    assert.ok(Object.values(catalog).every(value => typeof value === 'string' && value.trim()));
  }
});
test('unknown locales and keys fall back safely', () => {
  assert.equal(publicNavigationMessage('unknown', 'login'), 'Log in');
  assert.equal(publicNavigationMessage('el', 'login'), 'Σύνδεση');
  assert.equal(publicNavigationMessage('__proto__', 'login'), 'Log in');
  assert.equal(publicNavigationMessage('en', 'constructor'), '');
});
