import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLearningCourse, normalizeLearningLessons, summarizeLearningProgress, validateSavedCourse, validateSavedLessonProgress, resolveLearningCourse, COURSE_TARGET_ERROR } from '../src/lib/learn-data.mjs';

test('course metadata is trimmed and bounded', () => {
  assert.deepEqual(normalizeLearningCourse({ title: ' Methods ', subject: ' Study design ', description: ' A course ' }), { title: 'Methods', subject: 'Study design', description: 'A course' });
  assert.throws(() => normalizeLearningCourse({ title: ' ' }), /Course title/);
  assert.throws(() => normalizeLearningCourse({ title: 'A'.repeat(161) }), /160/);
});

test('lessons validate generated content, count, duplicate titles and quiz links', () => {
  const lessons = [
    { title: 'Design', objective: 'Understand design choices.', content: 'x'.repeat(30), quiz_id: '11111111-1111-4111-8111-111111111111' },
    { title: 'Analysis', objective: 'Interpret results.', content: 'y'.repeat(60) },
  ];
  assert.deepEqual(normalizeLearningLessons(lessons).map(item => item.quiz_id), ['11111111-1111-4111-8111-111111111111', null]);
  assert.throws(() => normalizeLearningLessons(lessons.slice(0, 0)), /1–20/);
  assert.throws(() => normalizeLearningLessons([{ ...lessons[0], content: 'short' }]), /at least 30 characters/);
  assert.throws(() => normalizeLearningLessons([lessons[0], { ...lessons[1], title: ' design ' }]), /same title/);
  assert.throws(() => normalizeLearningLessons([{ ...lessons[0], quiz_id: 'not-a-uuid' }]), /not valid/);
});

test('course completion is derived from persisted lesson progress', () => {
  assert.deepEqual(summarizeLearningProgress([{ id: 'a' }, { id: 'b' }, { id: 'c' }], [
    { lesson_id: 'a', status: 'completed' }, { lesson_id: 'b', status: 'in_progress' }, { lesson_id: 'foreign', status: 'completed' },
  ]), { completed: 1, total: 3, percent: 33 });
  assert.deepEqual(summarizeLearningProgress([], []), { completed: 0, total: 0, percent: 0 });
});

test('course save is accepted only when every requested lesson is confirmed', () => {
  const result = { id: '00000000-0000-4000-8000-000000000001', title: 'Basics', lesson_count: 3, created_at: '2027-01-01T00:00:00Z' };
  assert.equal(validateSavedCourse([result], 3, 'Basics').id, result.id);
  for (const bad of [[], [result, result], {...result, id: 'course'}, {...result, title: 'Different'}, {...result, created_at: null}]) assert.throws(() => validateSavedCourse(bad, 3, 'Basics'), /every lesson/);
  assert.throws(() => validateSavedCourse({ ...result, lesson_count: 2 }, 3), /every lesson/);
});

test('lesson progress requires a single matching receipt and consistent saved status', () => {
  const lesson = { id: '00000000-0000-4000-8000-000000000001', course_id: '00000000-0000-4000-8000-000000000002' };
  const date = '2026-12-01T00:00:00Z';
  const row = { id: '00000000-0000-4000-8000-000000000003', lesson_id: lesson.id, course_id: lesson.course_id, status: 'completed', completed_at: date, updated_at: date };
  assert.deepEqual(validateSavedLessonProgress([row], lesson, 'completed'), row);
  const opened = { ...row, status: 'in_progress', completed_at: null };
  assert.deepEqual(validateSavedLessonProgress(opened, lesson, 'in_progress'), opened);
  for (const bad of [[], [row, row], {...row, id: null}, {...row, course_id: 'other'}, {...row, lesson_id: 'other'}, {...row, status: 'in_progress'}, {...row, completed_at: null}, {...row, updated_at: 'invalid'}]) {
    assert.throws(() => validateSavedLessonProgress(bad, lesson, 'completed'), /Progress was not confirmed/);
  }
  assert.throws(() => validateSavedLessonProgress(row, lesson, 'in_progress'), /Progress was not confirmed/);
});

const olderCourseId = '12345678-1234-4234-8234-123456789abc';
const courseOwner = 'account-a';
const recentCourse = { id: '12345678-1234-4234-8234-123456789abd', user_id: courseOwner };
const olderCourse = { id: olderCourseId, user_id: courseOwner };

test('explicit older learning course resolves by exact owner-scoped lookup beyond list', async () => {
  const calls = [];
  const result = await resolveLearningCourse({ courses: [recentCourse], preferredId: olderCourseId, currentId: recentCourse.id, ownerId: courseOwner,
    lookup: async (...args) => { calls.push(args); return olderCourse; } });
  assert.deepEqual(calls, [[olderCourseId, courseOwner]]);
  assert.deepEqual(result, { courses: [olderCourse, recentCourse], selectedId: olderCourseId, targetError: '' });
});

test('missing, foreign and malformed course targets do not select an unrelated course', async () => {
  for (const target of [null, { ...olderCourse, user_id: 'other' }, { ...olderCourse, id: recentCourse.id }]) {
    const result = await resolveLearningCourse({ courses: [recentCourse], preferredId: olderCourseId, ownerId: courseOwner, lookup: async () => target });
    assert.deepEqual(result, { courses: [recentCourse], selectedId: '', targetError: COURSE_TARGET_ERROR });
  }
  for (const [id, owner] of [['../course', courseOwner], [olderCourseId, null], [olderCourseId, ' ']]) {
    const result = await resolveLearningCourse({ courses: [recentCourse], preferredId: id, ownerId: owner, lookup: async () => assert.fail('invalid target must not query') });
    assert.equal(result.selectedId, '');
    assert.equal(result.targetError, COURSE_TARGET_ERROR);
  }
  const outage = await resolveLearningCourse({ courses: [recentCourse], preferredId: olderCourseId, ownerId: courseOwner, lookup: async () => { throw new Error('private upstream detail'); } });
  assert.equal(outage.targetError, COURSE_TARGET_ERROR);
});

test('ordinary learning navigation keeps owned selection and does not fetch listed courses again', async () => {
  const lookup = async () => assert.fail('already listed course must not query');
  const courses = [recentCourse, olderCourse, { ...olderCourse, user_id: 'other' }];
  const current = await resolveLearningCourse({ courses, currentId: olderCourseId, ownerId: courseOwner, lookup });
  assert.deepEqual(current.courses, [recentCourse, olderCourse]);
  assert.equal(current.selectedId, olderCourseId);
  const exact = await resolveLearningCourse({ courses, preferredId: olderCourseId, ownerId: courseOwner, lookup });
  assert.equal(exact.selectedId, olderCourseId);
});
