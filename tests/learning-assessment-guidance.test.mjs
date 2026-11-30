import test from 'node:test';
import assert from 'node:assert/strict';
import { learningAssessmentGuidance } from '../src/lib/learning-assessment-guidance.mjs';

const lesson = { id: 'lesson-1', quiz_id: 'quiz-1' };

test('tutor guidance requests assessment before making a study recommendation', () => {
  assert.deepEqual(learningAssessmentGuidance(lesson, []), {
    attemptCount: 0, latest: null,
    text: 'No saved assessment result yet. Take the linked quiz to get practice guidance.',
  });
  assert.match(learningAssessmentGuidance({ id: 'lesson-2' }, []).text, /No assessment is linked/);
});

test('tutor guidance uses only valid lesson-linked saved quiz results and reports the latest score', () => {
  const attempts = [
    { learning_lesson_id: 'lesson-1', correct_count: 3, total_count: 5, completed_at: '2026-01-01T00:00:00Z' },
    { learning_lesson_id: 'lesson-1', correct_count: 5, total_count: 5, completed_at: '2026-02-01T00:00:00Z' },
    { learning_lesson_id: 'other-lesson', correct_count: 0, total_count: 1, completed_at: '2026-03-01T00:00:00Z' },
    { learning_lesson_id: 'lesson-1', correct_count: 9, total_count: 5, completed_at: '2026-04-01T00:00:00Z' },
    { learning_lesson_id: 'lesson-1', correct_count: 5, total_count: 5, completed_at: 'invalid' },
  ];
  assert.deepEqual(learningAssessmentGuidance(lesson, attempts), {
    attemptCount: 2,
    latest: { correct: 5, total: 5, percent: 100, completedAt: '2026-02-01T00:00:00Z' },
    changePercentagePoints: 40,
    reviewIntervalDays: 7,
    suggestedReviewDate: '2026-02-08',
    text: 'Consider a more challenging practice set, then check retention after a delay. This score does not establish mastery.',
  });
});

test('single or low saved scores recommend practice without claiming learner mastery', () => {
  const single = learningAssessmentGuidance(lesson, [{
    learning_lesson_id: 'lesson-1', correct_count: 1, total_count: 4, completed_at: '2026-01-01T00:00:00Z',
  }]);
  assert.equal(single.latest.percent, 25);
  assert.equal(single.reviewIntervalDays, 1);
  assert.equal(single.suggestedReviewDate, '2026-01-02');
  assert.match(single.text, /One result does not establish mastery/);
  const repeatedLow = learningAssessmentGuidance(lesson, [
    { learning_lesson_id: 'lesson-1', correct_count: 1, total_count: 4, completed_at: '2026-01-01T00:00:00Z' },
    { learning_lesson_id: 'lesson-1', correct_count: 2, total_count: 4, completed_at: '2026-01-02T00:00:00Z' },
  ]);
  assert.match(repeatedLow.text, /Revisit the lesson foundations/);
  assert.match(repeatedLow.text, /does not establish mastery/);
  assert.equal(repeatedLow.suggestedReviewDate, '2026-01-03');
});

test('a meaningful decline shortens the next spaced review interval', () => {
  const guidance = learningAssessmentGuidance(lesson, [
    { learning_lesson_id: 'lesson-1', correct_count: 3, total_count: 4, completed_at: '2026-02-02T00:00:00Z' },
    { learning_lesson_id: 'lesson-1', correct_count: 4, total_count: 4, completed_at: '2026-02-01T00:00:00Z' },
  ]);
  assert.equal(guidance.changePercentagePoints, -25);
  assert.equal(guidance.reviewIntervalDays, 1);
  assert.equal(guidance.suggestedReviewDate, '2026-02-03');
});
