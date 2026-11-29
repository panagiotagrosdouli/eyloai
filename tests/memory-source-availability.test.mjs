import assert from 'node:assert/strict';
import test from 'node:test';
import { loadCanonicalMemorySources, readOptionalEyraMessages } from '../src/lib/memory-source-availability.mjs';

const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';

test('a missing optional EYRA history table does not block Notes/Projects Memory sources', () => {
  for (const code of ['PGRST205', '42P01']) {
    assert.deepEqual(
      readOptionalEyraMessages({ data: null, error: { code, message: 'relation unavailable' } }, owner),
      { records: [], historyAvailable: false },
    );
  }
});

test('owner-matched EYRA message records remain searchable when configured', () => {
  const rows = [{ id: 'message-1', user_id: owner, content: 'private research notes' }];
  assert.deepEqual(
    readOptionalEyraMessages({ data: rows, error: null }, owner),
    { records: rows, historyAvailable: true },
  );
});

test('permission errors and provider failures must not silently become empty results', () => {
  for (const code of ['42501', 'PGRST301', 'PGRST116', '57014']) {
    const error = { code, message: 'Request failed' };
    assert.throws(() => readOptionalEyraMessages({ error, data: null }, owner), error);
  }
});

test('ownership and malformed response checks remain strict', () => {
  assert.throws(
    () => readOptionalEyraMessages({ data: [{ user_id: other }], error: null }, owner),
    /ownership mismatch/i,
  );
  assert.throws(
    () => readOptionalEyraMessages({ data: null, error: null }, owner),
    /invalid response/i,
  );
  assert.throws(
    () => readOptionalEyraMessages({ data: [], error: null }, ''),
    /ownership mismatch/i,
  );
});

test('Memory reads every owner-scoped Notes, Project and EYRA message page', async () => {
  const pageCalls = [];
  const entity = (kind, rows) => ({
    async listPage(sort, pageSize, offset, ownerId) {
      pageCalls.push([kind, sort, pageSize, offset, ownerId]);
      const items = rows.slice(offset, offset + pageSize);
      return { items, hasMore: offset + pageSize < rows.length };
    },
  });
  const messages = [0, 1, 2].map(index => ({ id: `m${index}`, user_id: owner, content: `msg ${index}` }));
  const supabase = { from(table) {
    assert.equal(table, 'eyra_messages');
    const query = {
      select() { return this; },
      eq(column, value) { assert.equal(column, 'user_id'); assert.equal(value, owner); return this; },
      order() { return this; },
      range(start, end) { return Promise.resolve({ data: messages.slice(start, end + 1), error: null }); },
    };
    return query;
  } };
  const result = await loadCanonicalMemorySources({
    entities: {
      Note: entity('note', [{ id: 'n1', title: 'N' }, { id: 'n2', title: 'N2' }, { id: 'n3', title: 'N3' }]),
      Project: entity('project', [{ id: 'p1', title: 'P' }]),
    },
    supabase, ownerId: owner, pageSize: 2, isCurrentOwner: id => id === owner,
  });
  assert.deepEqual(result.notes.map(row => row.id), ['n1', 'n2', 'n3']);
  assert.deepEqual(result.projects.map(row => row.id), ['p1']);
  assert.deepEqual(result.eyraMessages.map(row => row.id), ['m0', 'm1', 'm2']);
  assert.equal(result.historyAvailable, true);
  assert.ok(result.bytes > 0);
  assert.deepEqual(pageCalls.map(call => call.slice(0, 1).concat(call.slice(3))), [
    ['note', 0, owner], ['note', 2, owner], ['project', 0, owner],
  ]);
});

test('Memory rejects account changes, repeated pages and over-budget reads without partial results', async () => {
  const entities = {
    Note: { async listPage(_sort, _size, _offset, ownerId) { assert.equal(ownerId, owner); return { items: [{ id: 'n', content: 'x'.repeat(40) }], hasMore: false }; } },
    Project: { async listPage() { return { items: [], hasMore: false }; } },
  };
  const supabase = { from() { return { select() { return this; }, eq() { return this; }, order() { return this; }, range() { return Promise.resolve({ data: [], error: null }); } }; } };
  await assert.rejects(loadCanonicalMemorySources({ entities, supabase, ownerId: owner, isCurrentOwner: () => false }), error => error.code === 'ENTITY_OWNER_CHANGED');
  await assert.rejects(loadCanonicalMemorySources({ entities, supabase, ownerId: owner, maxBytes: 10 }), /20 MiB reading budget/i);
  const duplicates = { Note: { async listPage() { return { items: [{ id: 'same' }], hasMore: true }; } }, Project: entities.Project };
  const duplicateSupabase = { from() { return { select() { return this; }, eq() { return this; }, order() { return this; }, range() { return Promise.resolve({ data: [], error: null }); } }; } };
  await assert.rejects(loadCanonicalMemorySources({ entities: duplicates, supabase: duplicateSupabase, ownerId: owner, pageSize: 1 }), /changed while they were being read/i);
});
