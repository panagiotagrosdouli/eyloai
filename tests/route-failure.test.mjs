import test from 'node:test';
import assert from 'node:assert/strict';
import { routeFailureCode } from '../src/lib/route-failure.mjs';

test('route diagnostics distinguish offline, missing chunks and rendering without returning user data', () => {
  const error = { name: 'private@example.org', message: 'Failed to fetch dynamically imported module: /private?token=secret' };
  assert.equal(routeFailureCode(error, false), 'EYLO-OFFLINE');
  assert.equal(routeFailureCode(error, true), 'EYLO-MODULE');
  assert.equal(routeFailureCode({ name: 'ChunkLoadError' }), 'EYLO-MODULE');
  assert.equal(routeFailureCode({ name: error.name, message: 'private details' }), 'EYLO-RENDER');
  assert.equal(routeFailureCode({ get name() { throw Error('private'); } }), 'EYLO-RENDER');
  assert.equal(routeFailureCode(null), 'EYLO-RENDER');
});
