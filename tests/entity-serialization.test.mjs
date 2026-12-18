import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEntityFilters, rowToEntity, splitPayload, sameStoredEntityPayload, requireCreatedEntityRow } from '../src/services/entity-serialization.js';

test('entity writes keep every application field in the JSONB data column', () => {
  assert.deepEqual(splitPayload({
    title: 'Project',
    project_id: 'project-1',
    year: 2025,
    created_date: 'ignored client metadata',
    user_id: 'ignored user override',
    unknown: undefined,
  }), {
    data: { title: 'Project', project_id: 'project-1', year: 2025 },
  });
});

test('entity rows restore JSONB fields and database timestamps', () => {
  assert.deepEqual(rowToEntity({
    id: 'record-1',
    user_id: 'private-user-id',
    created_date: '2026-01-01T00:00:00Z',
    updated_date: '2026-01-02T00:00:00Z',
    data: { title: 'Saved paper', project_id: 'project-1' },
  }), {
    title: 'Saved paper',
    project_id: 'project-1',
    id: 'record-1',
    created_date: '2026-01-01T00:00:00Z',
    updated_date: '2026-01-02T00:00:00Z',
  });
});

test('empty and malformed JSONB data does not break entity reads', () => {
  assert.equal(rowToEntity(null), null);
  assert.deepEqual(rowToEntity({ id: 'record-2', data: null }), {
    id: 'record-2', created_date: '', updated_date: '',
  });
});

test('entity filters target JSONB data instead of nonexistent table columns', () => {
  const calls = [];
  const query = {
    contains(column, value) { calls.push({ column, value }); return this; },
  };

  assert.equal(applyEntityFilters(query, { project_id: 'project-1' }), query);
  assert.deepEqual(calls, [{ column: 'data', value: { project_id: 'project-1' } }]);
});

test('legacy business columns do not flatten canonical arrays or replace trusted identity/version', () => {
  const record = rowToEntity({ id: 'trusted', user_id: 'owner', version: 3,
    title: 'Legacy title', authors: '["A","B"]',
    data: { id: 'forged', version: 99, title: 'Canonical title', authors: ['A','B'] },
  });
  assert.equal(record.id, 'trusted');
  assert.equal(record.version, 3);
  assert.equal(record.title, 'Canonical title');
  assert.deepEqual(record.authors, ['A','B']);
  assert.equal(rowToEntity({ id: 'old', title: 'Unbridged legacy', data: {} }).title, 'Unbridged legacy');
});

test('owner receipts read only the database identity and never serialize it', () => {
  const data = { user_id: 'invented', version: 42, title: 'Snapshot' };
  const entity = rowToEntity({ id: 'real', user_id: 'owner-a', data });
  assert.equal(entity.user_id, 'owner-a');
  assert.equal(entity.version, undefined);
  assert.equal(rowToEntity({ id: 'real', data }).user_id, undefined);
  assert.equal(rowToEntity({ id: 'real', user_id: 'owner-b', data }).user_id, 'owner-b');
  assert.equal(Object.hasOwn({ ...entity }, 'user_id'), false);
  assert.equal(JSON.stringify(entity).includes('owner-a'), false);
  assert.throws(() => { entity.user_id = 'owner-b'; }, TypeError);
  assert.deepEqual(splitPayload(entity), { data: { title: 'Snapshot' } });
});

test('stable create recovery compares JSONB structurally rather than by object key order', () => {
  const stored = { tags: ['a', 'b'], source: { id: 'one', name: 'Research' }, nil: null };
  assert.equal(sameStoredEntityPayload(stored, { source: { name: 'Research', id: 'one' }, nil: null, tags: ['a', 'b'], ignored: undefined }), true);
  assert.equal(sameStoredEntityPayload(stored, { ...stored, tags: ['b','a'] }), false);
  assert.equal(sameStoredEntityPayload(stored, { ...stored, nil: undefined }), false);
  assert.equal(sameStoredEntityPayload(stored, { ...stored, source: { ...stored.source, id: 'two' } }), false);
  assert.equal(sameStoredEntityPayload(stored, { ...stored, extra: true }), false);
  assert.equal(sameStoredEntityPayload(null, {}), false);
  assert.equal(sameStoredEntityPayload([], []), false);
  assert.equal(sameStoredEntityPayload({}, { n: 1n }), false);
});

test('create receipts must confirm a canonical owner, identity and JSONB document', () => {
  const row = { id: 'record-a', user_id: 'owner-a', data: { title: 'Saved' } };
  assert.equal(requireCreatedEntityRow(row, 'owner-a'), row);
  assert.equal(requireCreatedEntityRow(row, 'owner-a', 'record-a'), row);
  for (const bad of [null, [], { ...row, id: '' }, { ...row, user_id: undefined }, { ...row, user_id: 'owner-b' }, { ...row, data: null }, { ...row, data: [] }]) {
    assert.throws(() => requireCreatedEntityRow(bad, 'owner-a'), { code: 'ENTITY_CREATE_UNCONFIRMED' });
  }
  assert.throws(() => requireCreatedEntityRow(row, 'owner-a', 'record-b'), { code: 'ENTITY_CREATE_UNCONFIRMED' });
  assert.throws(() => requireCreatedEntityRow(row, ''), { code: 'ENTITY_CREATE_UNCONFIRMED' });
});
