const textValue = value => String(value ?? '').trim();

export function normalizeLearningCourse(input = {}) {
  const title = textValue(input.title);
  const subject = textValue(input.subject);
  const description = textValue(input.description);
  if (!title || title.length > 160) throw new Error('Course title must contain 1–160 characters.');
  if (subject.length > 160) throw new Error('Course subject must be 160 characters or fewer.');
  if (description.length > 2000) throw new Error('Course description must be 2,000 characters or fewer.');
  return { title, subject, description };
}

export function normalizeLearningLessons(value, { min = 1, max = 20 } = {}) {
  if (!Array.isArray(value) || value.length < min || value.length > max) throw new Error(`A course needs ${min}–${max} lessons.`);
  const titles = new Set();
  return value.map((item, index) => {
    const title = textValue(item?.title);
    const objective = textValue(item?.objective);
    const content = textValue(item?.content);
    const quizId = textValue(item?.quiz_id) || null;
    const name = `Lesson ${index + 1}`;
    if (!title) throw new Error(`${name} needs a title.`);
    if (title.length > 160) throw new Error(`${name}: shorten the title to 160 characters.`);
    if (titles.has(title.toLocaleLowerCase())) throw new Error(`${name} has the same title as another lesson.`);
    if (!objective) throw new Error(`${name} needs an objective.`);
    if (objective.length > 500) throw new Error(`${name}: shorten the objective to 500 characters.`);
    if (content.length < 30) throw new Error(`${name} needs at least 30 characters of content. It has ${content.length}.`);
    if (content.length > 8000) throw new Error(`${name}: shorten the content to 8,000 characters.`);
    if (quizId && !/^[0-9a-f-]{36}$/i.test(quizId)) throw new Error(`${name} is linked to a quiz that is not valid.`);
    titles.add(title.toLocaleLowerCase());
    return { title, objective, content, quiz_id: quizId };
  });
}

export function summarizeLearningProgress(lessons, progress) {
  const rows = lessons || [];
  const byLesson = new Map((progress || []).map(item => [item.lesson_id, item]));
  const completed = rows.filter(lesson => byLesson.get(lesson.id)?.status === 'completed').length;
  return { completed, total: rows.length, percent: rows.length ? Math.round(completed * 100 / rows.length) : 0 };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const singleton = result => Array.isArray(result) ? (result.length === 1 ? result[0] : null) : result;
const validId = value => typeof value === 'string' && UUID.test(value);
const validDate = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

export function validateSavedCourse(result, expectedLessons, expectedTitle) {
  const row = singleton(result);
  if (!validId(row?.id) || !Number.isInteger(expectedLessons) || expectedLessons < 1 || expectedLessons > 20
    || row.lesson_count !== expectedLessons || !validDate(row.created_at)
    || (expectedTitle !== undefined && row.title !== expectedTitle)) {
    throw new Error('The saved course did not confirm every lesson. Reload and verify before retrying.');
  }
  return row;
}

export function validateSavedLessonProgress(result, lesson, nextStatus) {
  const row = singleton(result);
  if (!validId(row?.id) || !validId(lesson?.id) || !validId(lesson?.course_id)
    || row.lesson_id !== lesson.id || row.course_id !== lesson.course_id
    || !['in_progress', 'completed'].includes(nextStatus) || row.status !== nextStatus
    || !validDate(row.updated_at)
    || (nextStatus === 'completed' ? !validDate(row.completed_at) : row.completed_at !== null)) {
    throw new Error('Progress was not confirmed by the server. Reload before continuing.');
  }
  return row;
}

export const COURSE_TARGET_ERROR = 'The requested private course could not be loaded. Check access and retry.';

export async function resolveLearningCourse({ courses, preferredId, currentId, ownerId, lookup }) {
  const hasOwner = typeof ownerId === 'string' && Boolean(ownerId.trim());
  const owned = hasOwner && Array.isArray(courses) ? courses.filter(course => validId(course?.id) && course.user_id === ownerId) : [];
  if (!preferredId) {
    return { courses: owned, selectedId: owned.some(course => course.id === currentId) ? currentId : owned[0]?.id || '', targetError: '' };
  }
  if (owned.some(course => course.id === preferredId)) return { courses: owned, selectedId: preferredId, targetError: '' };
  try {
    if (!hasOwner || !validId(preferredId)) throw new Error(COURSE_TARGET_ERROR);
    const target = await lookup(preferredId, ownerId);
    if (target?.id !== preferredId || target.user_id !== ownerId) throw new Error(COURSE_TARGET_ERROR);
    return { courses: [target, ...owned], selectedId: preferredId, targetError: '' };
  } catch {
    return { courses: owned, selectedId: '', targetError: COURSE_TARGET_ERROR };
  }
}
