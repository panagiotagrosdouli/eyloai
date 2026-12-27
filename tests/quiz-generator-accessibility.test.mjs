import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('Quiz Generator preserves owner scope and keyboard-accessible authoring and attempts', () => {
  const page = read('pages/QuizGenerator.jsx');

  assert.match(page, /PrivateQuizGenerator key=\{user\.id\} ownerId=\{user\.id\}/);
  assert.match(page, /base44\.entities\.Note\.list\('-updated_date', 1000, ownerId\)/);
  assert.match(page, /\.eq\('user_id', session\.user\.id\)/);
  assert.match(page, /from\('quiz_attempts'\)/);
  assert.match(page, /delete\(\)\.eq\('id', selectedQuiz\.id\)\.eq\('user_id', session\.user\.id\)/);
  assert.match(page, /role=\{error \? 'alert' : 'status'\}/);
  assert.match(page, /aria-label="Preview quiz title"/);
  assert.ok((page.match(/focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/g) || []).length >= 20);
});
