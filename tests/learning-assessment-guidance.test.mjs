import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { learningAssessmentGuidance } from '../src/lib/learning-assessment-guidance.mjs';

const lesson = { id: 'lesson-1', quiz_id: 'quiz-1' };

test('study guidance only uses valid saved results linked to the active lesson', () => {
  const guidance = learningAssessmentGuidance(lesson, [
    { learning_lesson_id: 'lesson-1', correct_count: 3, total_count: 5, completed_at: '2026-01-01T00:00:00Z' },
    { learning_lesson_id: 'lesson-1', correct_count: 5, total_count: 5, completed_at: '2026-02-01T00:00:00Z' },
    { learning_lesson_id: 'other-lesson', correct_count: 0, total_count: 1, completed_at: '2026-03-01T00:00:00Z' },
    { learning_lesson_id: 'lesson-1', correct_count: 9, total_count: 5, completed_at: '2026-04-01T00:00:00Z' },
  ]);
  assert.equal(guidance.attemptCount, 2);
  assert.deepEqual(guidance.latest, { correct: 5, total: 5, percent: 100, completedAt: '2026-02-01T00:00:00Z' });
  assert.equal(guidance.reviewIntervalDays, 7);
  assert.equal(guidance.suggestedReviewDate, '2026-02-08');
  assert.match(guidance.text, /does not establish mastery/);
});

test('low scores and meaningful decline shorten the suggested review interval', () => {
  const low = learningAssessmentGuidance(lesson, [
    { learning_lesson_id: 'lesson-1', correct_count: 1, total_count: 4, completed_at: '2026-01-01T00:00:00Z' },
  ]);
  assert.equal(low.reviewIntervalDays, 1);
  assert.equal(low.suggestedReviewDate, '2026-01-02');
  const decline = learningAssessmentGuidance(lesson, [
    { learning_lesson_id: 'lesson-1', correct_count: 4, total_count: 4, completed_at: '2026-02-01T00:00:00Z' },
    { learning_lesson_id: 'lesson-1', correct_count: 3, total_count: 4, completed_at: '2026-02-02T00:00:00Z' },
  ]);
  assert.equal(decline.changePercentagePoints, -25);
  assert.equal(decline.reviewIntervalDays, 1);
  assert.equal(decline.suggestedReviewDate, '2026-02-03');
});

test('Learn loads only the signed-in owner’s linked attempts and renders the guidance', () => {
  const page = readFileSync(new URL('../src/pages/Learn.jsx', import.meta.url), 'utf8');
  assert.match(page, /from\('quiz_attempts'\)[\s\S]*?\.eq\('user_id', session\.user\.id\)[\s\S]*?\.in\('learning_lesson_id'/);
  assert.match(page, /learningAssessmentGuidance\(activeLesson, assessmentAttempts\)/);
  assert.match(page, /Suggested spaced review:/);
});
