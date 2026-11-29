import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDevicePreferencesImport } from '../src/lib/device-preferences-import.mjs';
import { DEFAULT_PREFERENCES } from '../src/lib/preferences.js';

const settingsPage = readFileSync(new URL('../src/pages/Settings.jsx', import.meta.url), 'utf8');
const exportFile = preferences => JSON.stringify({ type: 'eylo-device-preferences', version: 1, exported_at: '2026-11-29T12:00:00.000Z', preferences });

test('device preference import roundtrips the supported portable preference set', () => {
  const preferences = { ...DEFAULT_PREFERENCES, language: 'el', theme: 'dark', accent: 'teal', voice_style: 'academic', accessibility: ['focus', 'large_text'], ai_response_style: 'concise' };
  const result = parseDevicePreferencesImport(exportFile(preferences));
  assert.deepEqual(result.preferences, preferences);
  assert.equal(result.exported_at, '2026-11-29T12:00:00.000Z');
});

test('device preference import rejects unrelated files, unsupported settings and malformed accessibility data', () => {
  assert.throws(() => parseDevicePreferencesImport('{'), /valid JSON/);
  assert.throws(() => parseDevicePreferencesImport(JSON.stringify({ type: 'other', version: 1, preferences: DEFAULT_PREFERENCES })), /EYLO device-preferences/);
  assert.throws(() => parseDevicePreferencesImport(exportFile({ ...DEFAULT_PREFERENCES, theme: 'remote' })), /theme setting is not supported/);
  assert.throws(() => parseDevicePreferencesImport(exportFile({ ...DEFAULT_PREFERENCES, accessibility: ['focus', 'unknown'] })), /accessibility settings are invalid/);
});

test('device preference import is bounded and never imports cloud or account data', () => {
  assert.throws(() => parseDevicePreferencesImport(' '.repeat(256 * 1024 + 1)), /no larger than 256 KB/);
  assert.match(settingsPage, /pendingPreferencesImport\.preferences, notifications_browser: prefs\.notifications_browser/);
  assert.match(settingsPage, /does not change your account, cloud workspace or browser notification permission/);
  assert.match(settingsPage, /Import device preferences/);
  assert.match(settingsPage, /Review imported settings/);
  assert.match(settingsPage, /Apply these preferences/);
});
