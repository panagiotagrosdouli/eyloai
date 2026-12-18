import test from 'node:test';
import assert from 'node:assert/strict';
import { grantsSearchRows, euSearchRows } from '../src/lib/funding-provider-envelope.mjs';

test('Grants.gov distinguishes an explicit empty search from malformed success', () => {
  assert.deepEqual(grantsSearchRows({ errorcode: 0, data: { oppHits: [] } }), []);
  const hits = [{ id: 123 }];
  assert.equal(grantsSearchRows({ errorcode: 0, data: { oppHits: hits } }), hits);
  for (const data of [undefined, null, {}, { oppHits: null }, { oppHits: false }, { oppHits: '' }, { oppHits: {} }]) {
    assert.throws(() => grantsSearchRows({ errorcode: 0, data }), /Malformed Grants.gov/);
  }
  assert.throws(() => grantsSearchRows({ errorcode: 1, data: { oppHits: [] } }), /rejected/);
});

test('EU portal accepts explicit arrays from supported envelope locations only', () => {
  const rows = [{ metadata: { identifier: 'CALL-1' } }];
  for (const payload of [{ results: rows }, { data: { results: rows } }, { items: rows }]) {
    assert.equal(euSearchRows(payload), rows);
  }
  assert.deepEqual(euSearchRows({ results: [] }), []);
  for (const payload of [null, [], {}, { data: {} }, { results: null, items: [] },
    { results: false }, { results: {} }, { data: { results: null }, items: [] }, { items: '' }]) {
    assert.throws(() => euSearchRows(payload), /Malformed EU portal/);
  }
});
