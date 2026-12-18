import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDecisionDraft, normalizeDecision, normalizeDecisionList, validateDecision, readDecisionCollection, verifyDecisionReceipt, isSafeDecisionSourceUrl,
} from '../src/lib/decision-workspace.mjs';

function validDecision(overrides = {}) {
  return {
    ...createDecisionDraft('decision-1'),
    title: 'Choose a sampling plan',
    question: 'Which sampling plan best fits the study constraints?',
    status: 'planning',
    alternatives: [{ id: 'a', text: 'Stratified sample' }],
    criteria: [{ id: 'c', text: 'Coverage' }],
    evidence: [{ id: 'e', claim: 'The population has distinct subgroups.', source_label: 'Study protocol', source_url: 'https://example.org/protocol' }],
    ...overrides,
  };
}

test('decision validation requires a real question, supported state and valid evidence sources', () => {
  assert.equal(validateDecision(validDecision()).valid, true);
  assert.match(validateDecision(validDecision({ question: '' })).errors.join(' '), /question/i);
  assert.match(validateDecision(validDecision({ status: 'approved' })).errors.join(' '), /status/i);
  assert.match(validateDecision(validDecision({ evidence: [{ id: 'e', claim: 'Claim', source_label: 'Source', source_url: 'javascript:alert(1)' }] })).errors.join(' '), /HTTP or HTTPS/i);
});

test('decision validation rejects overlong and oversized lists instead of silently truncating saves', () => {
  assert.match(validateDecision(validDecision({ title: 'x'.repeat(161) })).errors.join(' '), /title/i);
  assert.match(validateDecision(validDecision({ review_date: '2026-02-31' })).errors.join(' '), /real calendar date/i);
  assert.match(validateDecision(validDecision({ alternatives: Array.from({ length: 13 }, (_, i) => ({ id: String(i), text: 'Option' })) })).errors.join(' '), /12 or fewer/i);
  assert.match(validateDecision(validDecision({ rationale: 'x'.repeat(6001) })).errors.join(' '), /6000 characters/i);
  assert.match(validateDecision(validDecision({ decision: 'x'.repeat(3001) })).errors.join(' '), /Recorded choice/i);
});

test('normalization keeps only supported fields, bounded rows, and valid source links are retained', () => {
  const normalized = normalizeDecision({
    ...validDecision(),
    unexpected: 'discarded',
    alternatives: [...validDecision().alternatives, { id: 'empty', text: '   ' }],
    evidence: [{ id: 'e', claim: 'Claim', source_label: 'Paper', source_url: 'https://example.org/paper' }],
  });
  assert.equal(normalized.unexpected, undefined);
  assert.equal(normalized.alternatives.length, 1);
  assert.equal(normalized.evidence[0].source_url, 'https://example.org/paper');
  assert.deepEqual(normalizeDecisionList(null), []);
  assert.equal(normalizeDecisionList([null, [], validDecision()]).length, 1);
  assert.equal(normalizeDecisionList(Array.from({ length: 105 }, (_, index) => validDecision({ id: String(index) }))).length, 105);
});

test('decision collection rejects duplicate records and duplicate editor row IDs',()=>{
  const row=validDecision();
  assert.throws(()=>readDecisionCollection([row,row]),/need review/);
  assert.throws(()=>readDecisionCollection([null]),/need review/);
  assert.equal(validateDecision(validDecision({alternatives:[{id:'a',text:'One'},{id:'a',text:'Two'}]})).valid,false);
  assert.deepEqual(readDecisionCollection([row]),[row]);
});
test('source links exclude credentials and executable URLs',()=>{
  assert.equal(isSafeDecisionSourceUrl('https://example.org/paper'),true);
  for(const url of ['https://user:pass@example.org/paper','javascript:alert(1)','https://example.org/a b','https://example.org/<x>']) assert.equal(isSafeDecisionSourceUrl(url),false);
});
test('decision receipt confirms exact project, owner and full record collection',()=>{
  const intended=[validDecision()];
  const receipt={id:'p',user_id:'owner',updated_date:'2026-12-13T10:00:00Z',decision_records:intended};
  assert.doesNotThrow(()=>verifyDecisionReceipt(receipt,'p','owner',intended));
  assert.throws(()=>verifyDecisionReceipt({...receipt,user_id:'other'},'p','owner',intended),/could not be verified/);
  assert.throws(()=>verifyDecisionReceipt({...receipt,decision_records:[]},'p','owner',intended),/could not be verified/);
  assert.throws(()=>verifyDecisionReceipt({...receipt,updated_date:null},'p','owner',intended),/could not be verified/);
});
