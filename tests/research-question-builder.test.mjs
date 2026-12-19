import test from 'node:test';
import assert from 'node:assert/strict';
import { buildResearchQuestionDraft, normalizeResearchQuestionField, verifyResearchQuestionSave } from '../src/lib/research-question-builder.mjs';

test('research question builder requires core PICO-style fields', () => {
  const incomplete = buildResearchQuestionDraft({ population: '', intervention: '', comparator: '', outcome: '' });
  assert.equal(incomplete.ok, false);
  assert.ok(incomplete.missing.includes('population'));
  assert.equal(normalizeResearchQuestionField('  adult   learners '), 'adult learners');
});

test('research question builder generates explicit non-prescriptive drafts', () => {
  const draft = buildResearchQuestionDraft({
    population: 'adult learners',
    intervention: 'spaced retrieval',
    comparator: 'restudy',
    outcome: 'delayed recall',
    timeframe: '12 weeks',
    questionType: 'comparison',
  });
  assert.equal(draft.ok, true);
  assert.match(draft.question, /adult learners/);
  assert.match(draft.question, /spaced retrieval/);
  assert.ok(draft.checks.some(check => check.id === 'design' && check.status === 'needs_review'));
});

test('research question save receipt verifies project, owner and canonical question', () => {
  const draft = { question: 'A draft question', question_type: 'association' };
  assert.equal(verifyResearchQuestionSave({ id: 'p1', user_id: 'u1', research_question_builder: draft }, 'p1', 'u1', draft), true);
  assert.equal(verifyResearchQuestionSave({ id: 'p1', user_id: 'u2', research_question_builder: draft }, 'p1', 'u1', draft), false);
});
