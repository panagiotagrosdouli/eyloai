import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPaperEvidenceScope } from '../src/lib/paper-evidence-scope.mjs';

test('full text, questions, claims, generation and saving cannot overlap in one evidence context', () => {
  for (const kind of ['fullText', 'question', 'claim', 'summary', 'save']) {
    const scope = createPaperEvidenceScope();
    const first = scope.begin(kind);
    for (const other of ['fullText', 'question', 'claim', 'summary', 'save']) assert.equal(scope.begin(other), null);
    assert.equal(scope.finish(first), true);
    assert.ok(scope.begin('fullText'));
  }
});

test('late completions cannot release or authorize a new request after clear or cancellation', async () => {
  const scope = createPaperEvidenceScope();
  const first = scope.begin('question');
  let resolve;
  const pending = new Promise(done => { resolve = done; }).then(() => [scope.isCurrent(first), scope.finish(first)]);
  scope.cancel('question');
  const second = scope.begin('question');
  resolve();
  assert.deepEqual(await pending, [false, false]);
  assert.equal(scope.isCurrent(second), true);
  scope.clear();
  assert.equal(scope.isCurrent(second), false);
  assert.equal(scope.finish(second), false);
  const third = scope.begin('fullText');
  scope.cancel('question');
  assert.equal(scope.isCurrent(third), true);
});

test('a revisited paper gets a separate scope, even with the same identity', () => {
  const old = createPaperEvidenceScope();
  const oldRequest = old.begin('claim');
  old.clear();
  const current = createPaperEvidenceScope();
  const currentRequest = current.begin('claim');
  assert.equal(current.isCurrent(oldRequest), false);
  assert.equal(old.isCurrent(oldRequest), false);
  assert.equal(current.isCurrent(currentRequest), true);
});

test('paper UI keys evidence context and guards every async completion', () => {
  const source = readFileSync(new URL('../src/components/eyra/PaperSummary.jsx', import.meta.url), 'utf8');
  assert.match(source, /<ScopedPaperSummary key=\{contextKey\}/);
  assert.match(source, /useLayoutEffect\(\(\) => \(\) => \{ requestScope\.clear\(\)/);
  for (const kind of ['fullText', 'question', 'claim', 'summary', 'save']) assert.ok(source.includes("requestScope.begin('" + kind + "')"));
  assert.equal((source.match(/requestScope\.finish\(request\)/g) || []).length, 5);
  assert.match(source, /setEvidence\(fullText\);\s*setSummary\(null\);\s*setConversation\(\[\]\);\s*setQuestion\(''\);\s*setClaim\(''\);\s*setClaimResult\(null\)/);
  assert.match(source, /requestScope\.cancel\('question'\); setAsking\(false\); setConversation\(\[\]\)/);
});


test('paper question UI uses the verified answer contract and identifies truncated retrieved bodies', () => {
  const source = readFileSync(new URL('../src/components/eyra/PaperSummary.jsx', import.meta.url), 'utf8');
  assert.match(source, /\.\.\.verifyPaperQuestionResult\(sourceText, result\)/);
  assert.doesNotMatch(source, /content: result\.answer/);
  assert.match(source, /source_truncated: body\.length > 24_000/);
  assert.match(source, /Only the first 24,000 characters/);
  assert.match(source, /source_truncated: evidence\.source_truncated === true/);
});
