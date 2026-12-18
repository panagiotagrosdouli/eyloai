import assert from 'node:assert/strict';
import test from 'node:test';
import { memoryMessageText, readOptionalEyraMessages, verifyMemorySourceRecords } from '../src/lib/memory-source-availability.mjs';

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

test('memory source collections require bounded distinct record identities and the initiating owner', () => {
  const valid = [{ id: 'one', user_id: owner }, { id: 'two', user_id: owner }];
  assert.equal(verifyMemorySourceRecords(valid, owner), valid);
  assert.deepEqual(verifyMemorySourceRecords([], owner), []);
  for (const rows of [[valid[0], valid[0]], [{ user_id: owner }], [{ id: ' ', user_id: owner }],
    [{ id: 'foreign', user_id: other }], [null], Array(1),
    Array.from({length: 1001}, (_, i) => ({id: String(i), user_id: owner})), null]) {
    assert.throws(() => verifyMemorySourceRecords(rows, owner));
  }
  assert.throws(() => readOptionalEyraMessages({ data: [valid[0], valid[0]], error: null }, owner), /ambiguous/);
});

test('optional history cannot hide missing caller identity or contradictory data', () => {
  const absent = { data: null, error: { code: 'PGRST205', message: 'relation unavailable' } };
  for (const invalid of [undefined, null, '', ' ', ' padded ', 42, {}]) {
    assert.throws(() => readOptionalEyraMessages(absent, invalid), /ownership mismatch/i);
    assert.throws(() => verifyMemorySourceRecords([], invalid), /invalid/i);
  }
  for (const data of [[], [{ id: 'one', user_id: owner }], { unexpected: true }]) {
    assert.throws(() => readOptionalEyraMessages({ ...absent, data }, owner), absent.error);
  }
  assert.deepEqual(readOptionalEyraMessages(absent, owner), { records: [], historyAvailable: false });
});

test('memory source identity cannot be padded or supplied on an array', () => {
  const arrayRow = Object.assign([], { id: 'one', user_id: owner });
  for (const row of [{ id: ' one ', user_id: owner }, arrayRow]) {
    assert.throws(() => verifyMemorySourceRecords([row], owner));
  }
});

test('canonical JSONB conversation text and legacy strings remain searchable without indexing metadata', () => {
  assert.equal(memoryMessageText({ text: 'scientific evidence', metadata: 'not searchable' }), 'scientific evidence');
  assert.equal(memoryMessageText('legacy research'), 'legacy research');
  assert.equal(memoryMessageText({ text: 'Ερευνητική μέθοδος' }), 'Ερευνητική μέθοδος');
  assert.equal(memoryMessageText({ text: '' }), '');
});
test('malformed conversation content fails closed without coercion or inherited text', () => {
  for (const content of [null, {}, { text: 4 }, ['private'], Object.create({ text: 'inherited' })]) {
    assert.throws(() => memoryMessageText(content), /could not be verified/);
  }
});
