import test from 'node:test';
import assert from 'node:assert/strict';
import { claimProjectCreation } from '../src/lib/project-creation-lock.mjs';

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
