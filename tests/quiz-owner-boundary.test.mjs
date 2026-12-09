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


test('quiz actions wait for matching loaded questions and freeze pending edit inputs', () => {
  assert.match(source, /loadedQuizId === selectedQuiz.id/);
  assert.match(source, /setLoadedQuizId\(selectedQuizId\)/);
  assert.match(source, /if \(operationRef.current \|\| !quizReady \|\| loading \|\| !selectedQuiz/);
  assert.match(source, /quizReady && startedAt && <form/);
  assert.match(source, /id="quiz-source" disabled=\{editorBusy\}/);
  assert.match(source, /type="checkbox" disabled=\{editorBusy\} checked=\{consent\}/);
  assert.match(source, /aria-label="Preview quiz title" disabled=\{editorBusy\}/);
  assert.match(source, /Leave this quiz\? Unsubmitted answers will be discarded/);
});


test('linked learning attempts cannot attach a fallback quiz to the original lesson', () => {
  assert.match(source, /selectedQuiz\?\.id === routeQuizId \? linkedLessonId : null/);
  assert.match(source, /p_lesson_id: assessmentLessonId/);
  assert.match(source, /setDetailRefresh\(value => value \+ 1\)/);
  assert.match(source, /Reload this quiz\? Unsubmitted answers will be discarded/);
});

test('quiz review exposes persisted progress and lets the owner revisit a saved attempt', () => {
  assert.match(source, /summarizeQuizAttempts\(attempts, selectedQuizId, questions\)/);
  assert.match(source, /id="quiz-attempt-history"/);
  assert.match(source, /Best recent score/);
  assert.match(source, /Recent average/);
  assert.match(source, /Latest change/);
});
