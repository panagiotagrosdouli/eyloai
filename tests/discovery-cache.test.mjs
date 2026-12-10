import test from 'node:test';
import assert from 'node:assert/strict';
import { createDiscoveryCache, discoveryCacheKey } from '../src/lib/discovery-cache.mjs';

const profile = { topic: 'Evidence study', level: 'researcher', goal: 'review', recency: 'balanced' };

test('same query cannot reuse a different account’s cached discovery', () => {
  const cache = createDiscoveryCache();
  const a = discoveryCacheKey('owner-a', profile);
  const b = discoveryCacheKey('owner-b', profile);
  cache.set(a, { summary: 'A only' });
  assert.equal(cache.get(b), null);
  cache.set(b, { summary: 'B only' });
  assert.deepEqual(cache.get(a), { summary: 'A only' });
  assert.deepEqual(cache.get(b), { summary: 'B only' });
});

test('unscoped discovery cannot populate or retrieve cache entries', () => {
  const cache = createDiscoveryCache();
  for (const owner of [undefined, null, '', ' ', 42]) {
    const key = discoveryCacheKey(owner, profile);
    assert.equal(key, null);
    cache.set(key, { summary: 'unscoped' });
    assert.equal(cache.get(key), null);
  }
  assert.equal(cache.get(discoveryCacheKey('owner-a', profile)), null);
});

test('expired entries are pruned on another key access and never revived', () => {
  let time = 0;
  const cache = createDiscoveryCache({ ttlMs: 100, now: () => time });
  const a = discoveryCacheKey('owner-a', profile);
  const b = discoveryCacheKey('owner-b', profile);
  cache.set(a, 'A');
  time = 99;
  assert.equal(cache.get(a), 'A');
  time = 100;
  assert.equal(cache.get(b), null);
  time = 99;
  assert.equal(cache.get(a), null);
});

test('cache capacity is bounded across accounts and replacement refreshes insertion order', () => {
  const cache = createDiscoveryCache({ maxEntries: 2 });
  const a = discoveryCacheKey('owner-a', profile);
  const b = discoveryCacheKey('owner-b', profile);
  const c = discoveryCacheKey('owner-c', profile);
  cache.set(a, 'A');
  cache.set(b, 'B');
  cache.set(a, 'A updated');
  cache.set(c, 'C');
  assert.equal(cache.get(b), null);
  assert.equal(cache.get(a), 'A updated');
  assert.equal(cache.get(c), 'C');
});

test('different query profiles and case-sensitive owner IDs do not collide', () => {
  assert.notEqual(discoveryCacheKey('owner-a', profile), discoveryCacheKey('Owner-a', profile));
  assert.notEqual(discoveryCacheKey('owner-a', profile), discoveryCacheKey('owner-a', { ...profile, goal: 'thesis' }));
  assert.notEqual(discoveryCacheKey('owner-a', profile), discoveryCacheKey('owner-a', { ...profile, topic: 'evidence study' }));
});
