import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/pages/QuizGenerator.jsx', import.meta.url), 'utf8');
test('quiz workspace scopes component and source notes by authenticated owner', () => {
  assert.match(source, /<PrivateQuizGenerator key=\{user.id\} ownerId=\{user.id\}/);
  assert.ok(source.includes('session.user.id !== ownerId'));
  assert.ok(source.includes("Note.list('-updated_date', 1000, ownerId)"));
  assert.ok(source.includes('Note.get(generatedFromNoteId, ownerId)'));
  assert.ok(source.includes('epoch !== loadEpoch.current'));
});
test('quiz operations share a synchronous lock and cancel generation on unmount', () => {
  assert.equal((source.match(/operationRef.current = true/g) || []).length, 4);
  assert.equal((source.match(/operationRef.current = false/g) || []).length, 4);
  assert.ok(source.includes('alive.current = false; loadEpoch.current += 1; abortRef.current?.abort()'));
});

test('quiz review exposes persisted progress and lets the owner revisit a saved attempt', () => {
  assert.match(source, /summarizeQuizAttempts\(attempts, selectedQuizId, questions\)/);
  assert.match(source, /id="quiz-attempt-history"/);
  assert.match(source, /Best recent score/);
  assert.match(source, /Recent average/);
  assert.match(source, /Latest change/);
});
