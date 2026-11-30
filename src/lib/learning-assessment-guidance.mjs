/** Summarize only saved, lesson-linked quiz attempts; this is practice guidance, not mastery certification. */
export function learningAssessmentGuidance(lesson, attempts = []) {
  if (!lesson?.id) return null;
  const valid = attempts.filter(attempt => attempt?.learning_lesson_id === lesson.id
    && Number.isInteger(attempt.correct_count) && Number.isInteger(attempt.total_count)
    && attempt.total_count > 0 && attempt.correct_count >= 0 && attempt.correct_count <= attempt.total_count
    && typeof attempt.completed_at === 'string' && Number.isFinite(Date.parse(attempt.completed_at)))
    .sort((left, right) => Date.parse(right.completed_at) - Date.parse(left.completed_at));
  if (!valid.length) {
    return { attemptCount: 0, latest: null, text: lesson.quiz_id
      ? 'No saved assessment result yet. Take the linked quiz to get practice guidance.'
      : 'No assessment is linked to this lesson yet.' };
  }

  const latest = valid[0];
  const percent = Math.round((latest.correct_count / latest.total_count) * 100);
  let text;
  if (valid.length === 1) {
    text = 'Use any missed items for another retrieval-practice session. One result does not establish mastery.';
  } else if (percent >= 85) {
    text = 'Consider a more challenging practice set, then check retention after a delay. This score does not establish mastery.';
  } else if (percent >= 60) {
    text = 'Review missed concepts and retry after a short delay. This score does not establish mastery.';
  } else {
    text = 'Revisit the lesson foundations, then retry the assessment. This score does not establish mastery.';
  }
  const previous = valid[1];
  const change = previous
    ? Math.round((latest.correct_count / latest.total_count - previous.correct_count / previous.total_count) * 100)
    : null;
  let reviewIntervalDays = percent < 60 ? 1 : percent < 85 ? 3 : 7;
  if (change !== null && change <= -10) reviewIntervalDays = Math.min(reviewIntervalDays, 1);
  const nextReview = new Date(latest.completed_at);
  nextReview.setUTCDate(nextReview.getUTCDate() + reviewIntervalDays);
  return {
    attemptCount: valid.length,
    latest: { correct: latest.correct_count, total: latest.total_count, percent, completedAt: latest.completed_at },
    changePercentagePoints: change,
    reviewIntervalDays,
    suggestedReviewDate: nextReview.toISOString().slice(0, 10),
    text,
  };
}
