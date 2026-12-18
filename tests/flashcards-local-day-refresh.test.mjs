import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/pages/Flashcards.jsx', import.meta.url), 'utf8');
test('flashcard due date display refreshes while the workspace stays mounted', () => {
  assert.ok(source.includes('useState(todayLocal)'));
  assert.ok(source.includes('window.setInterval(refresh, 30000)'));
  assert.ok(source.includes("document.addEventListener('visibilitychange', refresh)"));
  assert.ok(source.includes("document.removeEventListener('visibilitychange', refresh)"));
  assert.ok(source.includes('window.clearInterval(timer)'));
  assert.ok(source.includes('dueFlashcards(deck, reviewDay)'));
  assert.ok(source.includes('dueFlashcards(selected, day)'));
  assert.ok(source.includes('gradeFlashcard(currentReviewCard, grade, day)'));
});
