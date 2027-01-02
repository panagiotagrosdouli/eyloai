import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readablePapers, stanceCounts, stancePrompt, verifyStances } from '../src/lib/evidence-stance.mjs';
import { STANCE_COPY } from '../src/lib/stance-copy.mjs';

const abstract = finding => `We studied sleep and memory in adults living at home over two years with repeated tests. ${finding} Further work should follow other groups.`;
const papers = [
  { title: 'A', doi: '10.1/a', year: 2020, summary: abstract('Memory scores were lower after poor sleep (d = -0.45).') },
  { title: 'B', doi: '10.1/b', year: 2021, summary: abstract('Memory scores did not differ between good and poor sleepers.') },
  { title: 'C', doi: '10.1/c', year: 2022, is_retracted: true, summary: abstract('Memory scores were far lower after poor sleep in all groups.') },
];
const answer = { papers: [
  { id: 'P1', stance: 'supports', quote: 'Memory scores were lower after poor sleep (d = -0.45).', reason: 'r' },
  { id: 'P2', stance: 'contradicts', quote: 'Memory scores did not differ between good and poor sleepers.', reason: 'r' },
  { id: 'P3', stance: 'supports', quote: 'Memory scores were far lower after poor sleep in all groups.', reason: 'r' },
] };

test('stances stand on a sentence of the same paper, and retracted papers never count', () => {
  const results = verifyStances(answer, papers);
  assert.deepEqual(results.map(item => item.stance), ['supports', 'contradicts', 'supports']);
  assert.deepEqual(stanceCounts(results), { supports: 1, contradicts: 1, mixed: 0, unclear: 0, retracted: 1, total: 3 });
});

test('an invented, altered or borrowed sentence proves nothing', () => {
  for (const quote of ['Memory improved after poor sleep in this trial.', 'Memory scores were lower after poor sleep (d = 0.45).', 'Memory scores did not differ between good and poor sleepers.', 'Memory', '']) {
    const [item] = verifyStances({ papers: [{ id: 'P1', stance: 'supports', quote, reason: 'made up' }] }, papers);
    assert.deepEqual([item.stance, item.quote, item.reason, item.unproven], ['unclear', '', '', true], quote);
  }
  assert.deepEqual(verifyStances(null, papers).map(item => item.stance), ['unclear', 'unclear', 'unclear']);
});

test('only distinct papers with a real abstract are read, within the request limit', () => {
  assert.equal(readablePapers([...papers, { ...papers[0], title: 'Copy' }, { title: 'No abstract', doi: '10.1/d' }]).length, 3);
  const many = Array.from({ length: 30 }, (_, index) => ({ title: 't'.repeat(900), doi: `10.1/${index}`, summary: 'word '.repeat(2000) }));
  assert.ok(stancePrompt('c'.repeat(900), readablePapers(many)).length <= 24_000);
});

test('both languages have the same text', () => {
  const shape = value => Object.entries(value).map(([key, item]) => `${key}:${(item.match(/\{\w+\}/g) || []).sort().join()}`).sort().join('|');
  assert.equal(shape(STANCE_COPY.el), shape(STANCE_COPY.en));
});
