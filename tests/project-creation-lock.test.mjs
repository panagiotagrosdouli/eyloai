import test from 'node:test';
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

test('Discovery operation ID survives retry/reload, is account-scoped, and clears after confirmed completion', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333'];
  let next = 0;
  const createId = () => ids[next++];
  const first = getProjectCreationOperationId('owner-a', 'climate policy', storage, createId);
  assert.equal(getProjectCreationOperationId('owner-a', 'climate policy', storage, createId), first, 'reload/retry reuses the pending operation ID');
  const otherOwner = getProjectCreationOperationId('owner-b', 'climate policy', storage, createId);
  assert.notEqual(otherOwner, first, 'another owner gets a separate operation');
  clearProjectCreationOperationId('owner-a', 'climate policy', storage);
  assert.equal(getProjectCreationOperationId('owner-a', 'climate policy', storage, createId), ids[2], 'confirmed completion allows a new intent');
});

test('storage denial still returns a cryptographic operation UUID for the current attempt', () => {
  const denied = { getItem() { throw new Error('storage denied'); }, setItem() { throw new Error('storage denied'); } };
  const id = '33333333-3333-4333-8333-333333333333';
  assert.equal(getProjectCreationOperationId('owner-a', 'question', denied, () => id), id);
});

test('stable project replay requires matching ID, owner, and canonical JSON payload', () => {
  const existing = { id: 'project-id', user_id: 'owner-a', data: { title: 'Topic', status: 'active' } };
  const request = { ownerId: 'owner-a', stableId: 'project-id', data: { status: 'active', title: 'Topic' } };
  assert.equal(isExactOwnerCreateReplay(existing, request), true, 'JSON property order does not change payload identity');
  assert.equal(isExactOwnerCreateReplay(existing, { ...request, ownerId: 'owner-b' }), false);
  assert.equal(isExactOwnerCreateReplay(existing, { ...request, data: { ...request.data, title: 'Other topic' } }), false);
});
