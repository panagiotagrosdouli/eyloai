import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeScholarlyRecords } from '../src/lib/scholarly-record-identity.mjs';

test('explicit retraction survives provider ordering', () => {
  const published = { doi: '10.1234/example', title: 'Example study', source_index: 'A', publication_status: 'published' };
  const retracted = { ...published, source_index: 'B', is_retracted: true };
  for (const input of [[published, retracted], [retracted, published]]) {
    const [record] = mergeScholarlyRecords(input);
    assert.equal(record.is_retracted, true);
    assert.equal(record.publication_status, 'retracted');
    assert.equal(record.indexed_by.length, 2);
  }
});
