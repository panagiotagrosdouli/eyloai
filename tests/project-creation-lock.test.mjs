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

test('same-origin tabs serialize operation ID creation and cleanup with Web Locks', async () => {
  const values = new Map();
  const makeStorageSession = () => ({
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  });
  const tails = new Map();
  const requestedNames = [];
  const lockManager = {
    request(name, callback) {
      requestedNames.push(name);
      const previous = tails.get(name) || Promise.resolve();
      const current = previous.then(callback);
      const settled = current.then(() => undefined, () => undefined);
      tails.set(name, settled);
      return current.finally(() => {
        if (tails.get(name) === settled) tails.delete(name);
      });
    },
  };
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  let created = 0;
  const createId = () => ids[created++];

  const [first, second] = await Promise.all([
    getProjectCreationOperationId('owner-a', 'same research question', makeStorageSession(), createId, webcrypto, lockManager),
    getProjectCreationOperationId('owner-a', 'same research question', makeStorageSession(), createId, webcrypto, lockManager),
  ]);

  assert.equal(first, second, 'concurrent tabs reuse the same idempotency key');
  assert.equal(created, 1, 'only one tab creates an operation id');
  assert.equal(requestedNames[0], requestedNames[1], 'both tabs lock the same owner/query key');
  assert.equal(requestedNames[0].includes('same research question'), false, 'lock names do not expose the private query');

  await clearProjectCreationOperationId('owner-a', 'same research question', makeStorageSession(), first, webcrypto, lockManager);
  assert.equal(values.size, 0, 'completion clears the matched operation while holding the same lock');
  assert.equal(requestedNames[2], requestedNames[0]);
});

test('operation storage remains usable when Web Locks are unavailable', async () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
  const id = '33333333-3333-4333-8333-333333333333';
  assert.equal(await getProjectCreationOperationId('owner-a', 'question', storage, () => id, webcrypto, null), id);
  assert.equal(await getProjectCreationOperationId('owner-a', 'question', storage, () => '44444444-4444-4444-8444-444444444444', webcrypto, null), id);
});
