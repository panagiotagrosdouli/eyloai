import assert from 'node:assert/strict';
import { test } from 'node:test';
import { citationRecord } from '../src/lib/paper-citations.mjs';
import { readReferenceFile, saveReferences } from '../src/lib/reference-records.mjs';

const ris = 'TY  - JOUR\r\nTI  - Sleep and memory\r\nAU  - Smith, Jane A.\r\nAU  - van der Berg, Karl\r\nT2  - Journal of Examples\r\nPY  - 2021/05/01\r\nVL  - 12\r\nIS  - 3\r\nSP  - 45\r\nEP  - 67\r\nDO  - 10.5555/ABC\r\nKW  - sleep\r\nKW  - memory\r\nER  - \r\nTY  - BOOK\r\nAU  - Nobody\r\nER  - \r\n';
const bib = `@comment{x}\n@article{smith2021,\n title = {{Sleep} and {\\"o}ther \\'etudes \\& more},\n author = {Smith, Jane A. and Karl van der Berg and {World Health Organization}},\n journal = "Journal of {Examples}", year = 2021, volume={12}, number={3}, pages={45--67},\n doi = {https://doi.org/10.5555/abc}, keywords={sleep, memory}\n}\n@book(knuth, title={Art}, author={Knuth, Donald}, publisher={AW}, year={1968})`;
const csl = JSON.stringify([{ type: 'article-journal', title: 'Sleep and memory', author: [{ family: 'Berg', 'non-dropping-particle': 'van der', given: 'Karl' }, { literal: 'WHO' }], 'container-title': 'Journal of Examples', issued: { 'date-parts': [[2021]] }, volume: 12, page: '45-67', DOI: '10.5555/abc' }]);

test('the same article reads alike from RIS, BibTeX and CSL JSON', () => {
  for (const [name, input] of [['a.ris', ris], ['a.bib', bib], ['a.json', csl]]) {
    const { records: [item] } = readReferenceFile(name, input);
    const fields = citationRecord(item);
    assert.deepEqual([fields.container, fields.year, fields.volume, fields.pages, fields.doi, item.id], ['Journal of Examples', '2021', '12', '45–67', '10.5555/abc', 'doi:10.5555/abc'], name);
    assert.ok(fields.authors.some(person => person.family === 'van der Berg' && person.given === 'Karl'), name);
  }
});

test('BibTeX accents, braces, organisations and both bracket forms survive', () => {
  const { records, format } = readReferenceFile('library.bib', bib);
  assert.equal(format, 'BibTeX');
  assert.equal(records[0].title, 'Sleep and öther études & more');
  assert.deepEqual(records[0].citation_metadata.authors.at(-1), { family: 'World Health Organization', given: '' });
  assert.deepEqual(records[0].tags, ['sleep', 'memory']);
  assert.deepEqual([records[1].title, records[1].citation_metadata.type, records[1].citation_metadata.publisher], ['Art', 'book', 'AW']);
});

test('untitled records are counted, repeats are merged and other files refused', () => {
  const result = readReferenceFile('a.ris', ris + ris);
  assert.deepEqual([result.records.length, result.skipped, result.duplicates], [1, 2, 1]);
  assert.throws(() => readReferenceFile('a.txt', 'hello'), /RIS, BibTeX or CSL JSON/);
  assert.throws(() => readReferenceFile('a.json', '{"x":'), /could not be read/);
});

test('saving twice adds nothing, and one failure does not stop the rest', async () => {
  const stored = [];
  let refuse = true;
  const entities = { SavedPaper: {
    listPage: async (sort, size, offset, owner) => { assert.equal(owner, 'owner'); return { items: stored.slice(offset, offset + size), hasMore: stored.length > offset + size }; },
    create: async (item, owner) => { assert.equal(owner, 'owner'); if (item.title === 'Art' && refuse) throw new Error('offline'); stored.push(item); return item; },
  } };
  const { records } = readReferenceFile('library.bib', bib);
  const first = await saveReferences({ entities, records, ownerId: 'owner' });
  assert.deepEqual([first.saved, first.existing, first.failed.length], [1, 0, 1]);
  refuse = false;
  const second = await saveReferences({ entities, records, ownerId: 'owner' });
  assert.deepEqual([second.saved, second.existing, second.failed.length], [1, 1, 0]);
  const third = await saveReferences({ entities, records, ownerId: 'owner' });
  assert.deepEqual([third.saved, third.existing], [0, 2]);
});
