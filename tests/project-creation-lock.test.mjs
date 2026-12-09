import test from 'node:test';
import { webcrypto } from 'node:crypto';
import assert from 'node:assert/strict';
import { claimProjectCreation, clearProjectCreationOperationId, getProjectCreationOperationId } from '../src/lib/project-creation-lock.mjs';
import { isExactOwnerCreateReplay } from '../src/lib/stable-create-replay.mjs';

test('Discovery accepts only one project-creation attempt while the first is in flight', () => {
  const lock = { current: false };

  assert.equal(claimProjectCreation(lock), true);
  assert.equal(claimProjectCreation(lock), false);

  lock.current = false; // mirrors the component finally path
  assert.equal(claimProjectCreation(lock), true, 'a failed attempt can be retried after cleanup');
});

test('project-creation lock rejects an invalid lock object', () => {
  assert.throws(() => claimProjectCreation(null), /mutable lock/);
});

test('Discovery operation ID survives browser-session restart, is account-scoped, and clears after confirmed completion', async () => {
  const values = new Map();
  const makeStorageSession = () => ({ getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) });
  const firstBrowserSession = makeStorageSession();
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333'];
  let next = 0;
  const createId = () => ids[next++];
  const first = await getProjectCreationOperationId('owner-a', 'climate policy', firstBrowserSession, createId, webcrypto);
  assert.equal(await getProjectCreationOperationId('owner-a', 'climate policy', makeStorageSession(), createId, webcrypto), first, 'a new browser session reuses the durable pending operation ID');
  assert.equal([...values.keys()].some(key => key.includes('climate policy')), false, 'the private query is not stored in the local-storage key');
  const otherOwner = await getProjectCreationOperationId('owner-b', 'climate policy', makeStorageSession(), createId, webcrypto);
  assert.notEqual(otherOwner, first, 'another owner gets a separate operation');
  await clearProjectCreationOperationId('owner-a', 'climate policy', makeStorageSession(), first, webcrypto);
  assert.equal(await getProjectCreationOperationId('owner-a', 'climate policy', makeStorageSession(), createId, webcrypto), ids[2], 'confirmed completion allows a new intent');
});

test('storage denial still returns a cryptographic operation UUID for the current attempt', async () => {
  const denied = { getItem() { throw new Error('storage denied'); }, setItem() { throw new Error('storage denied'); } };
  const id = '33333333-3333-4333-8333-333333333333';
  assert.equal(await getProjectCreationOperationId('owner-a', 'question', denied, () => id, webcrypto), id);
});

test('stable project replay requires matching ID, owner, and canonical JSON payload', () => {
  const existing = { id: 'project-id', user_id: 'owner-a', data: { title: 'Topic', status: 'active' } };
  const request = { ownerId: 'owner-a', stableId: 'project-id', data: { status: 'active', title: 'Topic' } };
  assert.equal(isExactOwnerCreateReplay(existing, request), true, 'JSON property order does not change payload identity');
  assert.equal(isExactOwnerCreateReplay(existing, { ...request, ownerId: 'owner-b' }), false);
  assert.equal(isExactOwnerCreateReplay(existing, { ...request, data: { ...request.data, title: 'Other topic' } }), false);
});

test('a stale completion preserves a newer pending project operation', async () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333'];
  let next = 0;
  const createId = () => ids[next++];
  const first = await getProjectCreationOperationId('owner-a', 'question', storage, createId, webcrypto);
  await clearProjectCreationOperationId('owner-a', 'question', storage, first, webcrypto);
  const second = await getProjectCreationOperationId('owner-a', 'question', storage, createId, webcrypto);
  assert.notEqual(second, first);
  await clearProjectCreationOperationId('owner-a', 'question', storage, first, webcrypto);
  await clearProjectCreationOperationId('owner-a', 'question', storage, undefined, webcrypto);
  await clearProjectCreationOperationId('owner-b', 'question', storage, second, webcrypto);
  assert.equal(await getProjectCreationOperationId('owner-a', 'question', storage, createId, webcrypto), second);
});
