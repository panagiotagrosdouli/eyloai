import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('Personal Dashboard keeps owner-bound loading and keyboard-accessible actions', () => {
  const page = read('components/dashboard/EyraHome.jsx');

  assert.match(page, /visibleOwnerProfileState\(profileState, ownerId\)/);
  assert.match(page, /promiseWithTimeout\(buildUserProfile\(\)/);
  const styles = readFileSync(new URL('../src/components/dashboard/calm-home.css', import.meta.url), 'utf8');
  assert.match(styles, /\.calm-home :is\(button, a, textarea\):focus-visible/);
  // Destinations are exercised behaviourally in home-workspace-summary.test.mjs.
  assert.match(page, /buildContinueItems\(\{ projects, papers, searches \}\)/);
  assert.match(page, /aria-label="Quick workspace actions"/);
});
