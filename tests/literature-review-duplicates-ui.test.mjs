import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeLiteratureDoi, findLiteratureDuplicateCandidates } from '../src/lib/literature-duplicates.mjs';

test('recorded DOI normalization handles case and resolver prefixes without conflating distinct suffixes', () => {
  assert.equal(normalizeLiteratureDoi(' DOI: 10.1234/Ab.C '), '10.1234/ab.c');
  assert.equal(normalizeLiteratureDoi('https://dx.doi.org/10.1234/AB.C'), '10.1234/ab.c');
  assert.equal(normalizeLiteratureDoi('https://example.org/10.1234/AB.C'), '');
  assert.equal(normalizeLiteratureDoi('10.1234/a b'), '');
  assert.notEqual(normalizeLiteratureDoi('10.1234/a'), normalizeLiteratureDoi('10.1234/a.'));
});

test('duplicate groups preserve distinct record IDs and never infer identity from titles', () => {
  const papers = [
    { id: 'a', title: 'Same title', doi: '10.1234/A' },
    { id: 'b', title: 'Other title', url: 'https://doi.org/10.1234/a' },
    { id: 'c', title: 'Same title', doi: '10.1234/b' },
    { id: 'd', title: 'Same title' },
  ];
  const before = structuredClone(papers);
  assert.deepEqual(findLiteratureDuplicateCandidates([...papers, papers[0]]).map(g => [g.doi, g.papers.map(p => p.id)]), [['10.1234/a', ['a', 'b']]]);
  assert.deepEqual(papers, before);
  assert.deepEqual(findLiteratureDuplicateCandidates([papers[0], papers[0]]), []);
});

test('screening UI exposes candidates and explicitly preserves human decisions', () => {
  const source = readFileSync(new URL('../src/pages/LiteratureReview.jsx', import.meta.url), 'utf8');
  assert.match(source, /findLiteratureDuplicateCandidates\(papers\)/);
  assert.match(source, /aria-label="Possible duplicate publications"/);
  assert.match(source, /does not merge or exclude papers automatically/);
  assert.match(source, /isSafeLiteratureSourceUrl\(paper.url\)/);
});

test('invalid saved screening logs are preserved and do not render false zero totals or enable outline creation', () => {
  const source = readFileSync(new URL('../src/pages/LiteratureReview.jsx', import.meta.url), 'utf8');
  assert.match(source, /screening: saved\.screening === undefined \? \[\] : saved\.screening/);
  assert.match(source, /methodsAudit\.screeningTotalsAvailable \? <>\{counts\.considered\}/);
  assert.match(source, /Full-text totals unavailable until the screening log is corrected/);
  assert.match(source, /Screening editing is paused because this log is invalid/);
  assert.match(source, /!methodsAudit\.screeningTotalsAvailable \|\| counts\.included === 0/);
});
