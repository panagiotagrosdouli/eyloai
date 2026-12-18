import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_PREFERENCES } from '../src/lib/preferences.js';

test('first visit follows the device theme without asking for a choice', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const theme = readFileSync(new URL('../src/lib/theme.js', import.meta.url), 'utf8');
  const toggle = readFileSync(new URL('../src/components/marketing/ThemeToggle.jsx', import.meta.url), 'utf8');
  assert.equal(DEFAULT_PREFERENCES.theme, 'system');
  assert.doesNotMatch(app, /ThemeWelcomeChoice/);
  assert.match(theme, /let theme = 'system'/);
  assert.match(theme, /root\.style\.colorScheme/);
  assert.match(theme, /meta\[name="theme-color"\]/);
  assert.match(toggle, /savePreferences\(\{ theme: dark \? "light" : "dark" \}\)/);
  assert.match(readFileSync(new URL('../src/pages/Settings.jsx', import.meta.url), 'utf8'), /Theme & Display/);
});
