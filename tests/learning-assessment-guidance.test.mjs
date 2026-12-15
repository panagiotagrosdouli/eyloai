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

test('spaced review retains moderate and low repeated-score guidance and measured improvement', () => {
  const attempt = (correct_count, total_count, completed_at) => ({ learning_lesson_id: lesson.id, correct_count, total_count, completed_at });
  const improved = learningAssessmentGuidance(lesson, [attempt(3, 5, '2026-01-01T00:00:00Z'), attempt(5, 5, '2026-02-01T00:00:00Z')]);
  assert.equal(improved.changePercentagePoints, 40);
  const single = learningAssessmentGuidance(lesson, [attempt(1, 4, '2026-01-01T00:00:00Z')]);
  assert.equal(single.latest.percent, 25);
  assert.match(single.text, /One result does not establish mastery/);
  const repeated = learningAssessmentGuidance(lesson, [attempt(1, 4, '2026-01-01T00:00:00Z'), attempt(2, 4, '2026-01-02T00:00:00Z')]);
  assert.match(repeated.text, /Revisit the lesson foundations/);
  assert.match(repeated.text, /does not establish mastery/);
  assert.equal(repeated.suggestedReviewDate, '2026-01-03');
  const moderate = learningAssessmentGuidance(lesson, [attempt(3, 4, '2026-01-01T00:00:00Z')]);
  assert.equal(moderate.reviewIntervalDays, 3);
  assert.equal(moderate.suggestedReviewDate, '2026-01-04');
});
