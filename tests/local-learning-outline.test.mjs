import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLocalLearningOutline } from '../src/lib/local-learning-outline.mjs';

test('local learning outline preserves source text and creates editable sections', () => {
  const source = 'A'.repeat(20) + ' first concept. ' + 'B'.repeat(20) + ' second concept. ' + 'C'.repeat(20) + ' final concept.';
  const result = buildLocalLearningOutline({ source, subject: 'Methods', lessonCount: 3, sourceTitle: 'My note' });
  assert.equal(result.lessons.length, 3);
  assert.match(result.description, /no AI or external source/i);
  assert.match(result.lessons[0].content, /Source excerpt from My note/);
  assert.match(result.lessons.map(lesson => lesson.content).join(' '), /final concept/);
  assert.ok(result.lessons.every(lesson => lesson.title && lesson.objective && lesson.content.length > 30));
});

test('local learning outline rejects invalid input instead of inventing content', () => {
  assert.throws(() => buildLocalLearningOutline({ source: 'too short', lessonCount: 3 }), /30 characters/);
  assert.throws(() => buildLocalLearningOutline({ source: 'A'.repeat(40), lessonCount: 0 }), /1 and 8/);
});
