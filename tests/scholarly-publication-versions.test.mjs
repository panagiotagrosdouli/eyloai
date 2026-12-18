import test from 'node:test';
import assert from 'node:assert/strict';
import { markPossiblePublicationVersions } from '../src/lib/scholarly-record-identity.mjs';

const common = { title: 'A robust method for low light visual localization', authors: 'Alice Fixture, Bob Fixture', year: 2024 };
const preprint = { ...common, url: 'https://arxiv.org/abs/2407.21348v2', type: 'preprint' };
const article = { ...common, doi: '10.1234/fixture', year: 2025, type: 'journal-article' };

test('possible versions keep both citations, rank order and input records unchanged', () => {
  const input = [Object.freeze(article), Object.freeze(preprint)];
  const output = markPossiblePublicationVersions(input);
  assert.deepEqual(output, input.map(record => ({ ...record, possible_publication_version: true })));
  assert.equal(input[0].possible_publication_version, undefined);
  assert.deepEqual(markPossiblePublicationVersions([...input].reverse()), [...output].reverse());
});
test('missing authors, different authors, distant years and ambiguous types do not match', () => {
  for (const modified of [
    { ...article, authors: '' }, { ...article, authors: 'Other Author' },
    { ...article, year: 2030 }, { ...article, type: 'preprint' },
    { ...article, metadata_conflict: true }, { ...article, year: '' },
    { ...article, title: 'A different title' },
  ]) {
    assert.ok(markPossiblePublicationVersions([preprint, modified]).every(row => !row.possible_publication_version));
  }
});
test('stale flags are removed and arbitrary URLs cannot establish a preprint', () => {
  const output = markPossiblePublicationVersions([{ ...preprint, url: 'https://arxiv.org.evil.example/abs/2407.21348v2', possible_publication_version: true }, article]);
  assert.ok(output.every(row => !row.possible_publication_version));
});
