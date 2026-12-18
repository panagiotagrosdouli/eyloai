import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeScholarlyRecords } from '../src/lib/scholarly-record-identity.mjs';
test('same DOI retains conflicting provider dates without rewriting first record', () => {
  const a = { doi:'10.1234/example', title:'Example study', source_index:'Crossref', year:2024, publication_date:'2024-12-01' };
  const b = { ...a, source_index:'Europe PMC', year:2025, publication_date:'2025-01-01' };
  const [record] = mergeScholarlyRecords([a,b]);
  assert.equal(record.year, 2024);
  assert.equal(record.year_conflict, true);
  assert.equal(record.publication_date_conflict, true);
  assert.deepEqual(record.publication_metadata_sources.map(item => item.provider), ['Crossref','Europe PMC']);
});
