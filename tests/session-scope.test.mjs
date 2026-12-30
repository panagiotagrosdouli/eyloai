import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { workspaceDataError } from '../src/lib/workspace-schema-error.mjs';
import { normalizeLearningLessons } from '../src/lib/learn-data.mjs';

const read = file => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('signing out on one device leaves the others signed in unless every device is asked for', () => {
  assert.match(read('lib/supabase/auth.js'), /signOut\(\{ scope: everywhere \? 'global' : 'local' \}\)/);
  assert.match(read('lib/AuthContext.jsx'), /everywhere: options\?\.everywhere === true/);
  assert.match(read('pages/Settings.jsx'), /signOut\(\{ everywhere: true \}\)/);
});

test('a rejected lesson says what to change', () => {
  const lesson = { title: 'Sampling', objective: 'Choose a sample', content: 'x'.repeat(40) };
  assert.throws(() => normalizeLearningLessons([{ ...lesson, content: 'Too short' }]), /at least 30 characters of content\. It has 9\./);
  assert.throws(() => normalizeLearningLessons([lesson, { ...lesson }]), /Lesson 2 has the same title/);
  assert.throws(() => normalizeLearningLessons([{ ...lesson, objective: '' }]), /needs an objective/);
  assert.equal(normalizeLearningLessons([lesson]).length, 1);
});

test('a missing record is explained without database wording', () => {
  const error = workspaceDataError({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' });
  assert.equal(error.code, 'PGRST116');
  assert.match(error.message, /not in your workspace/);
  assert.doesNotMatch(error.message, /JSON|rows/);
});
