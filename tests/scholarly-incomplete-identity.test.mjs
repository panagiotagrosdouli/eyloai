import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeScholarlyRecords } from '../src/lib/scholarly-record-identity.mjs';

test('records without DOI or a normalized title remain separate and explicitly unverified', () => {
  const rows = mergeScholarlyRecords([
    { title: '', authors: '', year: null, source_index: 'OpenAlex' },
    { title: '   ', authors: '', year: null, source_index: 'OpenAlex' },
  ]);

  assert.equal(rows.length, 2);
  assert.notEqual(rows[0]._dedupeKey, rows[1]._dedupeKey);
  assert.ok(rows.every(row => row.identity_basis === 'insufficient_metadata'));
  assert.ok(rows.every(row => row.identity_warning === true));
});

test('incomplete records with stable provider IDs remain distinct and retain provenance', () => {
  const rows = mergeScholarlyRecords([
    { id: 'https://openalex.org/W101', title: 'Shared title', year: 2025, source_index: 'OpenAlex', url: 'https://openalex.org/W101' },
    { id: 'https://openalex.org/W102', title: 'Shared title', year: 2025, source_index: 'OpenAlex', url: 'https://openalex.org/W102' },
  ]);

  assert.equal(rows.length, 2, 'missing author metadata must prevent title/year-only matching');
  assert.ok(rows.every(row => row.identity_basis === 'provider_record_id'));
  assert.ok(rows.every(row => row.identity_warning === true));
  assert.deepEqual(rows.map(row => row.source_records[0].record_url), [
    'https://openalex.org/W101', 'https://openalex.org/W102',
  ]);
});

test('complete normalized title, author and year metadata can deduplicate without a DOI', () => {
  const rows = mergeScholarlyRecords([
    { title: 'Café-based Methods: A Study', authors: 'Ada Lovelace; Grace Hopper', year: 2024, source_index: 'OpenAlex', url: 'https://openalex.org/W1' },
    { title: 'Cafe based methods a study', authors: 'Ada Lovelace and Grace Hopper', year: 2024, source_index: 'Crossref', url: 'https://publisher.example/record' },
  ]);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].identity_basis, 'title_author_year_metadata');
  assert.equal(rows[0].identity_warning, undefined);
  assert.deepEqual(rows[0].indexed_by, ['OpenAlex', 'Crossref']);
  assert.equal(rows[0].source_records.length, 2);
});

test('valid DOI identity still deduplicates incomplete provider records without inventing a title match', () => {
  const rows = mergeScholarlyRecords([
    { doi: '10.1234/IDENTITY', title: '', source_index: 'OpenAlex', url: 'https://openalex.org/W5' },
    { doi: 'https://doi.org/10.1234/identity', title: 'Publication title', source_index: 'Crossref', url: 'https://doi.org/10.1234/identity' },
  ]);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].identity_basis, 'doi');
  assert.equal(rows[0].identity_warning, undefined);
  assert.deepEqual(rows[0].indexed_by, ['OpenAlex', 'Crossref']);
});
