import test from 'node:test';
import assert from 'node:assert/strict';
import { exportResearchCatalogJson, getResearchCatalogEntriesForOwner, normalizeResearchCatalogEntry, verifyResearchCatalogRows, verifyResearchCatalogSave, verifyResearchCatalogDelete, verifyResearchCatalogRefresh, validateResearchCatalogDeletionIds, verifyResearchCatalogAbsence, compareResearchCatalogFingerprint } from '../src/lib/research-catalog.mjs';

const entry = (overrides = {}) => ({
  id: '20000000-0000-4000-8000-000000000001', fileName: 'study.csv', sha256: 'a'.repeat(64),
  byteLength: 64, rowCount: 12, columnCount: 3, addedAt: '2026-11-12T10:00:00.000Z', ...overrides,
});

test('cloud catalog metadata rejects invalid names, sizes, dimensions, timestamps and hashes', () => {
  assert.deepEqual(normalizeResearchCatalogEntry(entry()), entry());
  assert.throws(() => normalizeResearchCatalogEntry(entry({ fileName: ' ' })), /file name/i);
  assert.throws(() => normalizeResearchCatalogEntry(entry({ fileName: 'bad\nname.csv' })), /file name/i);
  assert.throws(() => normalizeResearchCatalogEntry(entry({ byteLength: 5 * 1024 * 1024 + 1 })), /File size/);
  assert.throws(() => normalizeResearchCatalogEntry(entry({ rowCount: 10_001 })), /Row count/);
  assert.throws(() => normalizeResearchCatalogEntry(entry({ columnCount: 51 })), /Column count/);
  assert.throws(() => normalizeResearchCatalogEntry(entry({ sha256: 'not-a-hash' })), /SHA-256/);
  assert.throws(() => normalizeResearchCatalogEntry(entry({ id: 'not-a-uuid' })), /identifier/);
  assert.throws(() => normalizeResearchCatalogEntry(entry({ addedAt: 'invalid' })), /saved date/);
});

test('a catalog snapshot is visible only to the account that loaded it', () => {
  const entries = [entry()];
  const snapshot = { owner: 'account-a', entries };
  assert.equal(getResearchCatalogEntriesForOwner(snapshot, 'account-a'), entries);
  assert.deepEqual(getResearchCatalogEntriesForOwner(snapshot, 'account-b'), []);
  assert.deepEqual(getResearchCatalogEntriesForOwner(snapshot, ''), []);
  assert.deepEqual(getResearchCatalogEntriesForOwner({ owner: 'account-a', entries: 'invalid' }, 'account-a'), []);
});

test('catalog export contains only validated metadata and does not claim anonymity', () => {
  const serialized = exportResearchCatalogJson([entry()]);
  const parsed = JSON.parse(serialized);
  assert.equal(parsed.format, 'eylo-research-catalog-v2');
  assert.equal(parsed.rawDataIncluded, false);
  assert.equal(parsed.anonymityGuaranteed, false);
  assert.equal(parsed.entries[0].fileName, 'study.csv');
  assert.equal(serialized.includes('participant-secret'), false);
  assert.equal(serialized.includes('rawRows'), false);
  assert.throws(() => exportResearchCatalogJson([entry(), entry()]), /duplicate/);
});

test('catalog lists and receipts fail closed on malformed, duplicate or mismatched metadata', () => {
  assert.deepEqual(verifyResearchCatalogRows([entry()]), [entry()]);
  for (const bad of [null, {}, [entry(), entry()], Array(101).fill(entry()), [entry({rowCount:0})]]) assert.throws(() => verifyResearchCatalogRows(bad));
  const saved = entry({id:'20000000-0000-4000-8000-000000000002'});
  assert.deepEqual(verifyResearchCatalogSave(saved,entry()),saved);
  for (const bad of [entry({sha256:null}),entry({rowCount:13}),entry({fileName:'other.csv'}),entry({addedAt:'2026-11-13T10:00:00Z'})]) assert.throws(() => verifyResearchCatalogSave(bad,entry()));
  assert.doesNotThrow(() => verifyResearchCatalogDelete({id:saved.id},saved.id));
  for (const bad of [null, [{id:saved.id}], {id:'other'}]) assert.throws(() => verifyResearchCatalogDelete(bad,saved.id));
});

test('catalog refresh must confirm the same entry identity and metadata', () => {
  const saved = entry();
  assert.deepEqual(verifyResearchCatalogRefresh([saved], saved), saved);
  assert.throws(() => verifyResearchCatalogRefresh([], saved), /not found/);
  assert.throws(() => verifyResearchCatalogRefresh([entry({ id: '20000000-0000-4000-8000-000000000002' })], saved), /not found/);
  for (const patch of [{ fileName: 'other.csv' }, { rowCount: 13 }, { sha256: null }, { addedAt: '2026-11-13T10:00:00Z' }]) {
    assert.throws(() => verifyResearchCatalogRefresh([entry(patch)], saved), /could not be verified/);
  }
  assert.throws(() => verifyResearchCatalogRefresh([saved, saved], saved), /duplicate/);
});

test('catalog exact deletion readback is bounded, unique and fails closed on any remaining row', () => {
  const id = entry().id;
  assert.deepEqual(validateResearchCatalogDeletionIds([id]), [id]);
  for (const invalid of [[], null, [id,id], ['bad-id'], Array(101).fill(id)]) {
    assert.throws(() => validateResearchCatalogDeletionIds(invalid), /identifiers/);
  }
  assert.doesNotThrow(() => verifyResearchCatalogAbsence([]));
  for (const value of [null, {}, [{ id }], [{ id: 'other' }]]) {
    assert.throws(() => verifyResearchCatalogAbsence(value), /exact identifier/);
  }
});

test('local catalog fingerprint comparisons ignore filenames and distinguish missing and inconsistent metadata', () => {
  const local={sha256:'a'.repeat(64),byteLength:64,fileName:'renamed.csv'};
  assert.equal(compareResearchCatalogFingerprint(entry(),local),'match');
  assert.equal(compareResearchCatalogFingerprint(entry(),{...local,sha256:'b'.repeat(64)}),'different');
  assert.equal(compareResearchCatalogFingerprint(entry(),{...local,byteLength:65}),'inconsistent');
  assert.equal(compareResearchCatalogFingerprint(entry({sha256:null}),local),'unavailable');
  assert.equal(compareResearchCatalogFingerprint(entry(),{...local,sha256:'invalid'}),'unavailable');
  assert.equal(compareResearchCatalogFingerprint(entry({id:'invalid'}),local),'unavailable');
});


test('catalog metadata uses literal identities, fingerprints and dense collections', () => {
  const valid = entry({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' });
  const alternate = { ...valid, id: valid.id.toUpperCase() };
  for (const key of ['id', 'fileName', 'sha256', 'addedAt']) {
    for (const invalid of [[valid[key]], { toString: () => valid[key] }]) {
      assert.throws(() => normalizeResearchCatalogEntry({ ...valid, [key]: invalid }));
    }
  }
  assert.throws(() => normalizeResearchCatalogEntry(Object.assign([], valid)), /metadata record/);
  assert.throws(() => verifyResearchCatalogRows([Object.assign([], valid)]), /could not be verified/);
  assert.throws(() => verifyResearchCatalogRows(Array(1)), /could not be verified/);
  assert.throws(() => exportResearchCatalogJson(Array(1)), /metadata record/);
  assert.throws(() => exportResearchCatalogJson({}), /metadata collection/);
  assert.throws(() => verifyResearchCatalogRows([valid, alternate]), /duplicate/);
  assert.throws(() => exportResearchCatalogJson([valid, alternate]), /duplicate/);
  assert.deepEqual(verifyResearchCatalogRows([alternate]), [alternate]);
  assert.deepEqual(JSON.parse(exportResearchCatalogJson([alternate])).entries, [alternate]);
  assert.throws(() => validateResearchCatalogDeletionIds(Array(1)), /identifiers/);
  assert.throws(() => verifyResearchCatalogDelete({ id: 'invalid' }, 'invalid'), /identifiers/);
  assert.throws(() => verifyResearchCatalogDelete(Object.create({ id: valid.id }), valid.id), /could not be verified/);
  assert.equal(compareResearchCatalogFingerprint(valid, { sha256: [valid.sha256], byteLength: valid.byteLength }), 'unavailable');
  assert.equal(compareResearchCatalogFingerprint(valid, { sha256: valid.sha256, byteLength: valid.byteLength }), 'match');
});
