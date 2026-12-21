import test from 'node:test';
import assert from 'node:assert/strict';
import { persistDiscoveryHistory } from '../src/lib/discovery-history.mjs';

const finalResults = {
  discovery_profile: { level: 'student', goal: 'thesis', recency: 'recent' },
  source_indexes: ['OpenAlex'], retrieval_status: 'partial',
  papers: [{ id: 'paper-1' }], researchers: [],
};
const input = { ownerId: 'owner-a', topic: 'Research topic', finalResults, isCurrent: () => true };
const receipt = { id: 'history-1', user_id: 'owner-a', query: input.topic };

test('only one owner-bound insert stores the completed search and confirms the receipt', async () => {
  let calls = 0;
  const result = await persistDiscoveryHistory({ ...input, create: async (record, owner) => {
    calls++;
    assert.equal(owner, 'owner-a');
    assert.deepEqual(record, {
      query: input.topic, level: 'student', goal: 'thesis', recency: 'recent',
      source_indexes: ['OpenAlex'], retrieval_status: 'partial',
      results_summary: '1 papers, 0 researchers', saved: false,
    });
    return receipt;
  } });
  assert.equal(calls, 1);
  assert.deepEqual(result, { status: 'confirmed', id: 'history-1' });
});

test('wrong owner, query, missing ID and absent receipts never confirm', async () => {
  for (const entry of [{ ...receipt, user_id: 'owner-b' }, { ...receipt, query: 'other' }, { ...receipt, id: null }, null]) {
    let calls = 0;
    assert.deepEqual(await persistDiscoveryHistory({ ...input, create: async () => { calls++; return entry; } }), { status: 'unconfirmed' });
    assert.equal(calls, 1);
  }
});

test('an abandoned search never starts an insert', async () => {
  assert.deepEqual(await persistDiscoveryHistory({ ...input, isCurrent: () => false, create: () => assert.fail('Unexpected insert') }), { status: 'abandoned' });
});

test('a late successful receipt cannot update a replaced search or account', async () => {
  let current = true;
  let finish;
  const pending = persistDiscoveryHistory({ ...input, isCurrent: () => current, create: () => new Promise(resolve => { finish = resolve; }) });
  current = false;
  finish(receipt);
  assert.deepEqual(await pending, { status: 'abandoned' });
});

test('a late failed insert also cannot change the new search status', async () => {
  let current = true;
  let fail;
  const pending = persistDiscoveryHistory({ ...input, isCurrent: () => current, create: () => new Promise((_, reject) => { fail = reject; }) });
  current = false;
  fail(new Error('Network failed'));
  assert.deepEqual(await pending, { status: 'abandoned' });
});

test('sync and async insert failures stay unconfirmed without retry', async () => {
  for (const errorCreate of [() => { throw new Error('Unavailable'); }, async () => { throw new Error('Unknown outcome'); }]) {
    let calls = 0;
    assert.deepEqual(await persistDiscoveryHistory({ ...input, create: () => { calls++; return errorCreate(); } }), { status: 'unconfirmed' });
    assert.equal(calls, 1);
  }
});

test('missing owner never issues an insert', async () => {
  let calls = 0;
  assert.deepEqual(await persistDiscoveryHistory({ ...input, ownerId: '', create: () => { calls++; } }), { status: 'unconfirmed' });
  assert.equal(calls, 0);
});
test('a same-query receipt with contradictory provenance is never confirmed', async () => {
  for (const mismatch of [{id: ' '}, {id: {}}, {level: 'researcher'}, {goal: 'review'},
    {retrieval_status:'complete'}, {source_indexes: ['Crossref']}, {source_indexes: null}, {saved:true}]) {
    const result = await persistDiscoveryHistory({ ...input, create: async () => ({ ...receipt, ...mismatch }) });
    assert.equal(result.status, 'unconfirmed');
  }
});

test('missing retrieval status is not recorded as successful retrieval', async () => {
  const result = await persistDiscoveryHistory({ ...input, finalResults: {}, create: async payload => {
    assert.equal(payload.retrieval_status, 'unknown');
    return { ...receipt, ...payload };
  } });
  assert.equal(result.status, 'confirmed');
});
