import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearEyraCache,
  makeEyraCacheKey,
  rememberEyraCacheValue,
  resetEyraCacheForOwner,
} from '../src/lib/eyra-cache-key.mjs';

const date = new Date('2026-11-05T12:00:00Z');

test('personal EYRA cache keys are isolated by user', () => {
  const first = makeEyraCacheKey('monitor', 'user-a', { projects: ['a'] }, date);
  const second = makeEyraCacheKey('monitor', 'user-b', { projects: ['a'] }, date);
  assert.notEqual(first, second);
});

test('personal EYRA cache keys change when context changes', () => {
  assert.notEqual(
    makeEyraCacheKey('mission', 'user-a', { projects: ['a'] }, date),
    makeEyraCacheKey('mission', 'user-a', { projects: ['b'] }, date),
  );
});

test('personal EYRA cache keys are isolated by namespace and UTC day', () => {
  assert.notEqual(
    makeEyraCacheKey('monitor', 'user-a', {}, date),
    makeEyraCacheKey('analysis', 'user-a', {}, date),
  );
  assert.notEqual(
    makeEyraCacheKey('monitor', 'user-a', {}, date),
    makeEyraCacheKey('monitor', 'user-a', {}, new Date('2026-11-06T12:00:00Z')),
  );
});

test('personal EYRA cache keys reject an absent user identity', () => {
  assert.throws(() => makeEyraCacheKey('mission', '', {}, date), /user ID/);
});

test('volatile EYRA cache entries are cleared when the signed-in account changes', () => {
  const cache = new Map([['user-a-key', 'private result']]);
  assert.equal(resetEyraCacheForOwner(cache, 'user-a', 'user-a'), 'user-a');
  assert.equal(cache.get('user-a-key'), 'private result');
  assert.equal(resetEyraCacheForOwner(cache, 'user-a', 'user-b'), 'user-b');
  assert.equal(cache.size, 0);
});

test('volatile EYRA cache entries can be cleared when authentication is unavailable', () => {
  const cache = new Map([['private-key', 'private result']]);
  clearEyraCache(cache);
  assert.equal(cache.size, 0);
});

test('volatile EYRA caches refresh replaced values and evict oldest entries at their limit', () => {
  const cache = new Map();
  rememberEyraCacheValue(cache, 'a', 1, 2);
  rememberEyraCacheValue(cache, 'b', 2, 2);
  rememberEyraCacheValue(cache, 'a', 3, 2);
  rememberEyraCacheValue(cache, 'c', 4, 2);
  assert.deepEqual([...cache.entries()], [['a', 3], ['c', 4]]);
  assert.throws(() => rememberEyraCacheValue(cache, 'd', 5, 0), /between 1 and 100/);
});

test('invalid next identity clears previous account cache before rejecting', () => {
  for (const identity of [null, undefined, '', '   ', 123]) {
    const cache = new Map([['user-a-key', 'private result']]);
    assert.throws(() => resetEyraCacheForOwner(cache, 'user-a', identity), /user ID/);
    assert.equal(cache.size, 0);
  }
});
