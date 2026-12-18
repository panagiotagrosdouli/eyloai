import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = name => readFileSync(new URL('../src/pages/'+name+'.jsx', import.meta.url), 'utf8');
test('learning workspace account and request boundaries', () => {
  for (const name of ['Flashcards','StudyPlanner']) {
    const source = read(name);
    assert.ok(source.includes('key={user.id}'));
    assert.ok(source.includes('generation !== loadGeneration.current'));
    assert.ok(source.includes('ownerRef.current = null; loadGeneration.current += 1'));
  }
  const cards = read('Flashcards');
  assert.ok(cards.includes('FlashcardDeck.create(savePayload, ownerId)'));
  assert.ok(cards.includes('FlashcardDeck.delete(selected.id, ownerId)'));
  assert.ok(cards.includes('FlashcardDeck.updateIfUnchanged(selected.id, { cards }, selected.updated_date, ownerId)'));
  assert.ok(cards.includes('operationRef.current = true'));
});
test('study planner date refresh and notification filter semantics', () => {
  const planner = read('StudyPlanner');
  assert.ok(planner.includes('[items, filter, courseFilter, today]'));
  assert.ok(planner.includes('if (courseFilter && item.course !== courseFilter) return false;'));
  assert.ok(read('Notifications').includes('aria-pressed={filter === option.id}'));
});


test('Learn binds progress to loaded course and protects pending authoring inputs', () => {
  const source = read('Learn');
  assert.match(source, /loadedCourseId === selectedCourse.id/);
  assert.match(source, /setLoadedCourseId\(selectedCourseId\)/);
  assert.match(source, /!courseReady \|\| lesson.course_id !== courseRef.current/);
  assert.match(source, /setDetailRefresh\(value => value \+ 1\)/);
  assert.match(source, /aria-label="Preview course title" disabled=\{editorBusy\}/);
  assert.match(source, /id="learn-source" disabled=\{editorBusy\}/);
  assert.match(source, /type="checkbox" disabled=\{editorBusy\} checked=\{consent\}/);
  assert.match(source, /courseReady \? lessons.find/);
});
