import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeScholarlyRecords, scholarlyDoi } from '../src/lib/scholarly-record-identity.mjs';
import { rankPaperRecords } from '../src/lib/eyra-api.js';

test('only actual DOI identifiers become DOI keys; suffixes remain opaque', () => {
  assert.equal(scholarlyDoi('https://doi.org/10.1234/ABC%2Ftest.v2'), '10.1234/abc/test.v2');
  assert.equal(scholarlyDoi('https://arxiv.org/abs/1234.5678'), '');
  assert.equal(scholarlyDoi('not-a-doi'), '');
});
test('same-DOI duplicates retain both index records and fill only a missing same-title abstract', () => {
  const input = [
    { title: 'Climate coastal adaptation', doi: '10.1234/source', url: 'https://openalex.org/W1', source_index: 'OpenAlex', summary: '  ' },
    { title: 'Climate coastal adaptation', doi: 'https://doi.org/10.1234/SOURCE', url: 'https://doi.org/10.1234/source', source_index: 'Crossref', summary: 'Climate coastal adaptation methods from supplied metadata.' },
  ];
  const [paper] = mergeScholarlyRecords(input);
  assert.deepEqual(paper.indexed_by, ['OpenAlex', 'Crossref']);
  assert.equal(paper.summary_source, 'Crossref');
  assert.equal(paper.source_index, 'OpenAlex', 'primary source and benchmark source-count semantics remain unchanged');
  assert.equal(paper.source_records.length, 2);
  assert.equal(paper.summary, input[1].summary);
  assert.equal(input[0].summary, '  ', 'provider inputs are immutable');
  assert.equal(rankPaperRecords(input, 'climate coastal adaptation').length, 1);
});
test('conflicting DOI titles are disclosed and cannot donate an abstract to another title', () => {
  const records = mergeScholarlyRecords([
    { doi: '10.1234/same', title: 'Climate coastal adaptation', source_index: 'OpenAlex' },
    { doi: '10.1234/same', title: 'Unrelated cardiac study', summary: 'Unrelated findings', source_index: 'Crossref' },
  ]);
  assert.equal(records[0].metadata_conflict, true);
  assert.equal(records[0].summary, undefined);
});
test('title fallback keeps full titles and author/year distinctions, never invents DOI identity from source URLs', () => {
  const prefix = 'Research methods '.repeat(9);
  const rows = mergeScholarlyRecords([
    { title: `${prefix}coastal flooding`, url: 'https://example.org/one', year: 2025, authors: 'A' },
    { title: `${prefix}cancer screening`, url: 'https://example.org/two', year: 2025, authors: 'A' },
    { title: 'Review', year: 2024, authors: 'A' },
    { title: 'Review', year: 2025, authors: 'B' },
  ]);
  assert.equal(rows.length, 4);
  assert.ok(rows.every(row => !row._dedupeKey.startsWith('doi:')));
});

test('co-indexed arXiv DOI and versioned arXiv URL render once with both observed links', () => {
  const title = 'Detecting Intentions of Vulnerable Road Users Based on Collective Intelligence';
  const authors = 'Maarten Bieshaar, Günther Reitberger, Stefan Zernetsch, Bernhard Sick';
  const doi = '10.48550/arxiv.1809.03916';
  const url = 'http://arxiv.org/abs/1809.03916v1';
  const observed = [
    { id: 'https://openalex.org/W2891134537', doi, title, authors, year: 2018, url: `https://doi.org/${doi}`, source_index: 'OpenAlex' },
    { id: url, doi: '', title, authors, year: 2018, url, source_index: 'arXiv', summary: 'Abstract from this exact arXiv revision.' },
  ];
  const merged = mergeScholarlyRecords(observed);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].doi, doi);
  assert.deepEqual(merged[0].source_records, [
    { provider: 'OpenAlex', record_url: `https://doi.org/${doi}` },
    { provider: 'arXiv', record_url: url },
  ]);
  assert.equal(merged[0].summary, undefined, 'do not transfer an abstract from a specific revision to an unversioned record');
  assert.equal(rankPaperRecords(observed, 'vulnerable road users intentions').length, 1);

  const firstVersion = mergeScholarlyRecords([...observed].reverse())[0];
  assert.equal(firstVersion._dedupeKey, merged[0]._dedupeKey);
  assert.equal(firstVersion.url, url);
  assert.equal(firstVersion.doi, '', 'do not replace the primary revision citation with the unversioned DOI');
  assert.equal(firstVersion.summary_source, 'arXiv');
});

test('same title and authors cannot merge a distinct publisher DOI with an arXiv preprint', () => {
  const metadata = { title: 'The exact same title', authors: 'Alice Fixture', year: 2020 };
  const rows = mergeScholarlyRecords([
    { ...metadata, doi: '10.1234/publisher', url: 'https://arxiv.org/abs/2003.01234v2', source_index: 'Crossref' },
    { ...metadata, doi: '10.48550/arXiv.2003.01234', url: 'https://doi.org/10.48550/arXiv.2003.01234', source_index: 'OpenAlex' },
    { ...metadata, url: 'https://arxiv.org/pdf/2003.01234v1.pdf', source_index: 'arXiv' },
    { ...metadata, doi: '10.48550/arxiv.2003.01234v2', source_index: 'Other index' },
  ]);
  assert.equal(rows.length, 3, 'publisher and explicitly versioned DOI stay distinct from the unversioned work key');
  assert.deepEqual(rows[1].indexed_by, ['OpenAlex', 'arXiv']);
  assert.deepEqual(rows[0].indexed_by, ['Crossref']);
  assert.deepEqual(rows[2].indexed_by, ['Other index']);
});

test('arXiv identity requires a canonical identifier and an exact trusted record URL', () => {
  const doiRecord = { doi: '10.48550/arxiv.1809.03916', title: 'Fixture DOI result', source_index: 'OpenAlex' };
  const rejected = [
    'https://arxiv.org.evil.example/abs/1809.03916v1',
    'https://arxiv.org@evil.example/abs/1809.03916v1',
    'https://someone@arxiv.org/abs/1809.03916v1',
    'https://arxiv.org:8080/abs/1809.03916v1',
    'https://arxiv.org/search?query=/abs/1809.03916v1',
    'https://arxiv.org/abs/1809.03916v0',
    'https://arxiv.org/abs/1809.03916%76%31',
    'https://arxiv.org/abs/1809.3916v1',
    'https://arxiv.org/abs/1813.03916v1',
  ];
  for (const url of rejected) {
    const rows = mergeScholarlyRecords([doiRecord, { title: 'Not an identifier match', url, source_index: 'arXiv' }]);
    assert.equal(rows.length, 2, url);
    assert.ok(!rows[1]._dedupeKey.startsWith('arxiv:'), url);
  }
  assert.equal(mergeScholarlyRecords([
    { doi: '10.48550/arxiv.hep-th/9901001', title: 'A historical article' },
    { url: 'https://arxiv.org/abs/hep-th/9901001v2', title: 'A historical article' },
  ]).length, 1);
});

 test('DOI identity rejects encoded controls and invisible format characters', () => {
  for (const suffix of ['abc%00def', 'abc%0Adef', 'abc%E2%80%8Bdef', 'abc\u0007def']) {
    assert.equal(scholarlyDoi('10.1234/' + suffix), '');
  }
  assert.equal(scholarlyDoi('10.1234/abc.v2'), '10.1234/abc.v2');
});
