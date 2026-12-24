import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INTERFACE_LOCALE, INTERFACE_LOCALES, resolveInterfaceLocale } from '../src/lib/interface-locale.mjs';

test('interface locale defaults to English and does not advertise untranslated languages', () => {
  assert.equal(DEFAULT_INTERFACE_LOCALE, 'en');
  assert.deepEqual(INTERFACE_LOCALES, ['en']);
  for (const value of [undefined, null, '', 'en-US', 'EN-gb', 'el-GR', 'ar', 'zh-Hant', 'not_a_locale']) {
    assert.equal(resolveInterfaceLocale(value), 'en');
  }
});
