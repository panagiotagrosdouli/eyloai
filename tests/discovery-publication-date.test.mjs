import test from 'node:test';
import assert from 'node:assert/strict';
import { completePublicationDate } from '../src/lib/eyra-api.js';
test('provider dates preserve only valid complete calendar dates', () => {
  assert.equal(completePublicationDate([2024, 2, 29]), '2024-02-29');
  assert.equal(completePublicationDate('2024-02-29'), '2024-02-29');
  for (const value of [[2024], [2024, 2], [2025, 2, 29], '2025-02-30', '2025-01', null]) assert.equal(completePublicationDate(value), '');
});
