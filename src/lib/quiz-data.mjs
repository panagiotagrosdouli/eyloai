const cleanText = value => typeof value === 'string' ? value.trim() : '';
const choiceIndex = value => typeof value === 'number' ? value : typeof value === 'string' && /^[0-3]$/.test(value) ? Number(value) : NaN;

export function normalizeQuizQuestions(value, { min = 3, max = 20 } = {}) {
  if (!Array.isArray(value) || value.length < min || value.length > max) throw new Error(`A quiz needs ${min}–${max} questions.`);
  const seen = new Set();
  return value.map((item, index) => {
    const prompt = cleanText(item?.prompt);
    const options = Array.isArray(item?.options) ? item.options.map(cleanText) : [];
    const correctIndex = typeof item?.correct_index === 'number' ? item.correct_index : NaN;
    const explanation = cleanText(item?.explanation);
    const key = prompt.toLocaleLowerCase();
    if (!prompt || prompt.length > 2000 || options.length !== 4 || options.some(option => !option || option.length > 500)
      || new Set(options.map(option => option.toLocaleLowerCase())).size !== 4 || explanation.length > 2000 || !explanation
      || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3 || seen.has(key)) {
      throw new Error(`Question ${index + 1} has invalid or duplicate content.`);
    }
    seen.add(key);
    return { prompt, options, correct_index: correctIndex, explanation };
  });
}

export function normalizeQuizTitle(input = {}) {
  const title = cleanText(input.title);
  const subject = cleanText(input.subject);
  if (!title || title.length > 160) throw new Error('Quiz title must contain 1–160 characters.');
  if (subject.length > 160) throw new Error('Quiz subject must be 160 characters or fewer.');
  return { title, subject };
}

export function buildQuizAnswers(questions, selected = {}) {
  const answerIds = new Set();
  return (questions || []).map(question => {
    const index = Object.hasOwn(selected, question.id) ? choiceIndex(selected[question.id]) : NaN;
    if (!question.id || answerIds.has(question.id) || !Number.isInteger(index) || index < 0 || index > 3) {
      throw new Error('Choose one answer for every quiz question.');
    }
    answerIds.add(question.id);
    return { question_id: question.id, selected_index: index };
  });
}

export function validateQuizAttempt(result, questions, submittedAnswers, quizId = null) {
  const row = Array.isArray(result) ? result[0] : result;
  if (!row?.id || !Array.isArray(questions) || !questions.length || row.total_count !== questions.length
    || (quizId && row.quiz_id !== quizId)
    || !Number.isInteger(row.correct_count) || row.correct_count < 0 || row.correct_count > row.total_count
    || !Number.isFinite(Date.parse(row.completed_at)) || !Array.isArray(row.answers) || row.answers.length !== questions.length) {
    throw new Error('The saved quiz result was incomplete. Reload the quiz before continuing.');
  }
  const submitted = new Map(submittedAnswers.map(answer => [answer.question_id, answer.selected_index]));
  const ids = new Set();
  for (const answer of row.answers) {
    if (!answer?.question_id || ids.has(answer.question_id) || !submitted.has(answer.question_id)
      || answer.selected_index !== submitted.get(answer.question_id) || typeof answer.is_correct !== 'boolean') {
      throw new Error('The saved quiz result did not match your submitted answers.');
    }
    ids.add(answer.question_id);
  }
  if (ids.size !== questions.length || questions.some(question => !ids.has(question.id))) throw new Error('The saved quiz result did not include every question.');
  if (row.correct_count !== row.answers.filter(answer => answer.is_correct).length) throw new Error('The saved quiz score did not match its answers.');
  return row;
}

/** Summarize only owner-scoped attempts whose stored answers match the saved questions. */
export function summarizeQuizAttempts(attempts, quizId, questions) {
  const questionCount = Array.isArray(questions) ? questions.length : 0;
  if (!Array.isArray(attempts) || typeof quizId !== 'string' || !quizId
      || !Number.isInteger(questionCount) || questionCount < 1) {
    return { attempts: [], attemptCount: 0, bestPercent: null, averagePercent: null, latestPercent: null, change: null };
  }
  const questionsById = new Map(questions.map(question => [question.id, question]));
  const valid = attempts.filter(row => {
    if (row?.quiz_id !== quizId || typeof row.id !== 'string' || !row.id
        || row.total_count !== questionCount
        || !Number.isInteger(row.correct_count) || row.correct_count < 0 || row.correct_count > questionCount
        || !Number.isFinite(Date.parse(row.completed_at))
        || !Array.isArray(row.answers) || row.answers.length !== questionCount) return false;
    const seen = new Set();
    for (const answer of row.answers) {
      const question = questionsById.get(answer?.question_id);
      if (!question || seen.has(answer.question_id)
          || !Array.isArray(question.options) || !Number.isInteger(question.correct_index)
          || !Number.isInteger(answer.selected_index) || answer.selected_index < 0 || answer.selected_index >= question.options.length
          || typeof answer.is_correct !== 'boolean'
          || answer.is_correct !== (answer.selected_index === question.correct_index)) return false;
      seen.add(answer.question_id);
    }
    return seen.size === questionCount && row.correct_count === row.answers.filter(answer => answer.is_correct).length;
  });
  valid.sort((left, right) => Date.parse(right.completed_at) - Date.parse(left.completed_at));
  const percentages = valid.map(row => quizPercent(row.correct_count, row.total_count));
  return {
    attempts: valid,
    attemptCount: valid.length,
    bestPercent: percentages.length ? Math.max(...percentages) : null,
    averagePercent: percentages.length ? Math.round(percentages.reduce((sum, value) => sum + value, 0) / percentages.length) : null,
    latestPercent: percentages[0] ?? null,
    change: percentages.length > 1 ? percentages[0] - percentages[1] : null,
  };
}

export function quizPercent(correct, total) {
  if (!Number.isInteger(correct) || !Number.isInteger(total) || total < 1 || correct < 0 || correct > total) return 0;
  return Math.round(correct * 100 / total);
}
