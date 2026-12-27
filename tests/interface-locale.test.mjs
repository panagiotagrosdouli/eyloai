import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INTERFACE_LOCALE, INTERFACE_LOCALES, resolveInterfaceLocale, translateInterface } from '../src/lib/interface-locale.mjs';

test('interface locale supports the reviewed workspace languages', () => {
  assert.equal(DEFAULT_INTERFACE_LOCALE, 'en');
  assert.deepEqual(INTERFACE_LOCALES, ['en', 'el', 'fr', 'de', 'es', 'it', 'pt', 'ar', 'zh', 'ja', 'ko', 'tr']);
  assert.equal(resolveInterfaceLocale('el-GR'), 'el');
  assert.equal(resolveInterfaceLocale('ar'), 'ar');
  assert.equal(resolveInterfaceLocale('zh-Hant'), 'zh');
  assert.equal(resolveInterfaceLocale('not_a_locale'), 'en');
  assert.equal(translateInterface('el', 'Tools'), 'Εργαλεία');
  assert.equal(translateInterface('ar', 'Settings'), 'الإعدادات');
  assert.equal(translateInterface('fr', 'unknown label'), 'unknown label');
});
