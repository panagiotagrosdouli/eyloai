import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCanvasOutline, CLAIM_STATUS, createEvidenceClaim, normalizeCanvasSnapshot } from '../src/lib/research-canvas.mjs';

test('supported claims require source identity', () => {
  assert.throws(
    () => createEvidenceClaim({ text: 'A finding', status: CLAIM_STATUS.SUPPORTED }),
    /at least one source/,
  );
});

test('insufficient evidence does not become a finding', () => {
  const claim = createEvidenceClaim({
    text: 'No sufficient evidence was found',
    status: CLAIM_STATUS.INSUFFICIENT,
  });
  const outline = buildCanvasOutline({
    question: 'Does treatment X improve outcome Y?',
    papers: [],
    claims: [claim],
  });
  assert.match(outline, /No source-supported introduction claim is available/);
  assert.match(outline, /No findings can be reported/);
  assert.match(outline, /INSUFFICIENT/);
});

test('page-linked claims retain source and page in the draft', () => {
  const claim = createEvidenceClaim({
    text: 'The study reported a statistically significant association.',
    status: CLAIM_STATUS.SUPPORTED,
    sourceIds: ['paper-1'],
    pageLinks: [{ sourceId: 'paper-1', page: 12, excerpt: 'The association remained significant.' }],
  });
  const outline = buildCanvasOutline({
    question: 'What was reported by the selected study?',
    papers: [{ id: 'paper-1', title: 'Selected Study', authors: 'Smith', year: '2026', url: 'https://example.org/study' }],
    claims: [claim],
  });
  assert.match(outline, /Selected Study, page 12/);
  assert.match(outline, /The association remained significant/);
  assert.match(outline, /https:\/\/example\.org\/study/);
});

test('project snapshots restore only valid evidence claims', () => {
  const snapshot = normalizeCanvasSnapshot({
    question: '  What evidence is available?  ',
    selectedPaperIds: ['paper-1', 'paper-1', ''],
    claims: [
      { text: 'Supported finding', status: CLAIM_STATUS.SUPPORTED, sourceIds: ['paper-1'], pageLinks: [{ sourceId: 'paper-1', page: 4, excerpt: 'Excerpt' }] },
      { text: '', status: CLAIM_STATUS.SUPPORTED, sourceIds: ['paper-1'] },
    ],
  });
  assert.equal(snapshot.question, 'What evidence is available?');
  assert.deepEqual(snapshot.selectedPaperIds, ['paper-1']);
  assert.equal(snapshot.claims.length, 1);
  assert.equal(snapshot.claims[0].pageLinks[0].page, 4);
});
