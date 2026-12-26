import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('Personal Dashboard keeps owner-bound loading and keyboard-accessible actions', () => {
  const page = read('components/dashboard/EyraHome.jsx');

  assert.match(page, /visibleOwnerProfileState\(profileState, ownerId\)/);
  assert.match(page, /promiseWithTimeout\(buildUserProfile\(\)/);
  assert.match(page, /focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/);
  assert.ok((page.match(/focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/g) || []).length >= 10);
  assert.match(page, /to=\{\'\/projects\/\' \+ encodeURIComponent\(project\.id\)\}/);
  assert.match(page, /Ask EYRA/);
  assert.match(page, /aria-label="Quick workspace actions"/);
  assert.match(page, /aria-label="Workspace areas"/);
});
