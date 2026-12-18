import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeResearchData, compareResearchNumericColumns } from '../src/lib/research-data.mjs';

// Independent two-pass reference for bounded integer observations.
// Unlike the production online scaled algorithm, these sums are exact integers.
test('descriptive statistics and Pearson agree with independent integer moment formulas', () => {
  let seed = 19373;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed % 2001) - 1000;
  };
  const close = (actual, expected) => {
    assert.ok(Number.isFinite(actual));
    assert.ok(Math.abs(actual - expected) <= 1e-10 * Math.max(1, Math.abs(expected)),
      'actual=' + actual + ', reference=' + expected);
  };
  for (let trial = 0; trial < 128; trial++) {
    const n = 5 + trial;
    const pairs = Array.from({ length: n }, () => [next(), next()]);
    const dataset = { headers: ['x', 'y'], rows: pairs.map(pair => pair.map(String)) };
    const [x, y] = [0, 1].map(i => pairs.map(pair => pair[i]));
    const sum = values => values.reduce((a, b) => a + b, 0);
    const sx = sum(x), sy = sum(y);
    const xx = n * sum(x.map(v => v * v)) - sx * sx;
    const yy = n * sum(y.map(v => v * v)) - sy * sy;
    const xy = n * sum(x.map((v, i) => v * y[i])) - sx * sy;
    const summaries = summarizeResearchData(dataset, { minimumCellSize: 1 });
    for (const [i, values, total, moment] of [[0, x, sx, xx], [1, y, sy, yy]]) {
      const stats = summaries[i].statistics;
      const ordered = [...values].sort((a, b) => a - b);
      const middle = Math.floor(n / 2);
      assert.equal(stats.count, n);
      assert.equal(stats.min, ordered[0]);
      assert.equal(stats.max, ordered[n - 1]);
      close(stats.mean, total / n);
      close(stats.median, n % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2);
      close(stats.sampleStandardDeviation, Math.sqrt(moment / (n * (n - 1))));
    }
    const result = compareResearchNumericColumns(dataset, 'x', 'y', { minimumCellSize: 1 });
    assert.equal(result.available, true);
    assert.equal(result.pairs, n);
    close(result.pearsonR, xy / Math.sqrt(xx * yy));
  }
});
