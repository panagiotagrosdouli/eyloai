import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('Learn keeps owner-bound flows and keyboard-accessible controls', () => {
  const page = read('pages/Learn.jsx');

  assert.match(page, /<PrivateLearn key=\{user\.id\} ownerId=\{user\.id\} \/>/);
  assert.match(page, /expectedUserId: ownerId/);
  assert.match(page, /htmlFor="lesson-tutor-question"/);
  assert.match(page, /id="lesson-tutor-question"/);
  assert.match(page, /aria-label="Course completion"/);
  assert.ok((page.match(/focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/g) || []).length >= 10);
  assert.match(page, /ownerId/);
});
