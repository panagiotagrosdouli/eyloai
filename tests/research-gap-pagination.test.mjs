import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeResearchGapPaperPages, RESEARCH_GAP_PAPER_PAGE_SIZE } from '../src/lib/research-gap-pagination.mjs';

test('research evidence pages append unique stable paper IDs in source order', () => {
  const first = [{ id: 'paper-1', title: 'First' }, { id: 'paper-2', title: 'Second' }];
  const next = [{ id: 'paper-2', title: 'Duplicate page boundary' }, { id: 'paper-3', title: 'Third' }, { title: 'No stable identity' }];
  assert.deepEqual(mergeResearchGapPaperPages(first, next), [
    { id: 'paper-1', title: 'First' },
    { id: 'paper-2', title: 'Second' },
    { id: 'paper-3', title: 'Third' },
  ]);
});

test('Research Gap Finder pages remain bounded to a single indexed request', () => {
  assert.equal(RESEARCH_GAP_PAPER_PAGE_SIZE, 100);
  assert.deepEqual(mergeResearchGapPaperPages(null, [{ id: 'paper-1' }]), [{ id: 'paper-1' }]);
});
