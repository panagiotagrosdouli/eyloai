import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyMemoryConsent, verifyMemoryView, MEMORY_LIST_LIMIT, filterMemoryView } from '../src/lib/eyra-memory-view.mjs';
const owner = 'owner-fixture';
const preference = { user_id: owner, long_term_memory_enabled: true };
const row = { id: '00000000-0000-4000-8000-000000000001', user_id: owner, category: 'interest', content: 'Research', provenance: 'user_asserted', created_date: '2026-01-01T00:00:00Z', expires_at: '2026-04-01T00:00:00Z' };

test('memory accepts empty first-time settings and valid owner records including expired entries', () => {
  assert.deepEqual(verifyMemoryView(null, [], owner), { enabled: false, rows: [] });
  assert.deepEqual(verifyMemoryView(preference, [row], owner), { enabled: true, rows: [row] });
});
test('memory rejects malformed settings and unverified, duplicate or excessive records', () => {
  for (const bad of [undefined, [], false, { ...preference, user_id: 'other' }, { ...preference, long_term_memory_enabled: 'true' }]) {
    assert.throws(() => verifyMemoryView(bad, [], owner));
  }
  for (const bad of [null, {}, [null], [row, row], Array(MEMORY_LIST_LIMIT + 1).fill(row),
    [{ ...row, user_id: 'other' }], [{ ...row, id: null }], [{ ...row, category: 'invented' }],
    [{ ...row, content: ' ' }], [{ ...row, content: 'a'.repeat(2001) }], [{ ...row, provenance: 'model' }],
    [{ ...row, expires_at: 'invalid' }], [{ ...row, created_date: null }]]) {
    assert.throws(() => verifyMemoryView(preference, bad, owner));
  }
});
test('memory consent requires exactly one receipt with matching owner and boolean', () => {
  assert.deepEqual(verifyMemoryConsent(preference, owner, true), preference);
  assert.deepEqual(verifyMemoryConsent([preference], owner, true), preference);
  for (const bad of [null, [], [preference, preference], [null], { ...preference, user_id: 'other' },
    { ...preference, long_term_memory_enabled: false }, { ...preference, long_term_memory_enabled: 'true' }]) {
    assert.throws(() => verifyMemoryConsent(bad, owner, true));
  }
});

test('memory filter searches locally with category and expiry without accent sensitivity', () => {
  const rows=[{...row,content:'Ερευνητική μνήμη'},{...row,id:'00000000-0000-4000-8000-000000000002',category:'goal',content:'Research goal',expires_at:'2027-01-01T00:00:00Z'}];
  const now=Date.parse('2026-06-01T00:00:00Z');
  assert.deepEqual(filterMemoryView(rows,owner,{query:'μνημη',expiry:'expired',now}),[rows[0]]);
  assert.deepEqual(filterMemoryView(rows,owner,{category:'goal',expiry:'active',now}),[rows[1]]);
  assert.deepEqual(filterMemoryView(rows,owner,{query:'not found',now}),[]);
});
test('local memory filters fail closed for wrong owner, bad records and unsupported options', () => {
  for (const options of [{category:'invalid'},{expiry:'invalid'},{query:'a'.repeat(201)},{now:NaN}]) assert.deepEqual(filterMemoryView([row],owner,options),[]);
  assert.deepEqual(filterMemoryView([row],'other'),[]);
  assert.deepEqual(filterMemoryView([row,row],owner),[]);
  assert.deepEqual(filterMemoryView([row,{...row,user_id:'other'}],owner),[]);
});


test('owner memory view rejects sparse rows and case-equivalent UUID duplicates', () => {
  const lower = { ...row, id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' };
  const upper = { ...lower, id: lower.id.toUpperCase() };
  for (const rows of [Array(1), [lower, , row], [lower, upper]]) {
    assert.throws(() => verifyMemoryView(preference, rows, owner), /could not be verified/);
    assert.deepEqual(filterMemoryView(rows, owner), []);
  }
  assert.deepEqual(verifyMemoryView(preference, [upper], owner).rows, [upper]);
  assert.deepEqual(verifyMemoryView(preference, [lower, row], owner).rows, [lower, row]);
});
