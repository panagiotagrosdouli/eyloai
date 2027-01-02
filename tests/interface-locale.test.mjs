import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_INTERFACE_LOCALE, INTERFACE_LOCALES, getInterfaceLocale, resolveInterfaceLocale, translateInterface } from '../src/lib/interface-locale.mjs';

test('interface locale supports the reviewed workspace languages', () => {
  assert.equal(DEFAULT_INTERFACE_LOCALE, 'en');
  for (const code of ['en', 'el', 'fr', 'de', 'es', 'it', 'pt', 'ar', 'zh', 'ja', 'ko', 'tr', 'hi', 'bn', 'ru', 'id', 'vi', 'fa', 'ur']) assert.ok(INTERFACE_LOCALES.includes(code), code);
  assert.equal(resolveInterfaceLocale('fil-PH'), 'tl');
  assert.equal(resolveInterfaceLocale('el-GR'), 'el');
  assert.equal(resolveInterfaceLocale('ar'), 'ar');
  assert.equal(resolveInterfaceLocale('zh-Hant'), 'zh');
  assert.equal(resolveInterfaceLocale('not_a_locale'), 'en');
  assert.equal(translateInterface('el', 'Tools'), 'Εργαλεία');
  assert.equal(translateInterface('ar', 'Settings'), 'الإعدادات');
  assert.equal(translateInterface('fr', 'unknown label'), 'unknown label');
});

test('first visit follows a supported browser language and saved choice wins', () => {
  const previousNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { language: 'el-GR' } });
  try {
    assert.equal(getInterfaceLocale({ getItem: () => null }), 'el');
    assert.equal(getInterfaceLocale({ getItem: () => JSON.stringify({ language: 'fr' }) }), 'fr');
    assert.equal(getInterfaceLocale({ getItem: () => JSON.stringify({ language: 'unsupported' }) }), 'en');
  } finally {
    if (previousNavigator === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { configurable: true, value: previousNavigator });
  }
});
