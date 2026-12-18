import test from 'node:test';
import assert from 'node:assert/strict';
import { queryBootstrapIntervals } from '../scripts/lib/discovery-bootstrap.mjs';
const row = (id, value) => ({ id, precision_at_5: value, precision_at_10: value, ndcg_at_10: value, duplicate_rate_at_10: value });

test('identical query scores give identical percentile endpoints', () => {
  const result = queryBootstrapIntervals([row('a', 0.5), row('b', 0.5)]);
  assert.equal(result.queries, 2);
  assert.deepEqual(result.intervals.precision_at_5, { lower: 0.5, upper: 0.5 });
});
test('resampling uses entire queries and is seeded and order invariant', () => {
  const rows = [row('a', 0), row('b', 1)];
  const result = queryBootstrapIntervals(rows);
  assert.deepEqual(result.intervals.ndcg_at_10, { lower: 0, upper: 1 });
  assert.deepEqual(result, queryBootstrapIntervals(rows.reverse()));
});
test('one query does not produce a misleading confidence interval', () => {
  const result = queryBootstrapIntervals([row('a', 1)]);
  assert.ok(Object.values(result.intervals).every(value => value === null));
});
test('rejects duplicate queries, absent scores and invalid settings', () => {
  assert.throws(() => queryBootstrapIntervals([row('a', 0), row('a', 1)]), /Unique/);
  assert.throws(() => queryBootstrapIntervals([row('a', NaN)]), /Invalid metric/);
  assert.throws(() => queryBootstrapIntervals([row('a', 1)], { replicates: 1 }), /Invalid/);
});
