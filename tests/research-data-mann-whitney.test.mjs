import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResearchCsv, researchMannWhitney, exportResearchMannWhitneyCsv } from '../src/lib/research-data.mjs';

test('exact Mann–Whitney U matches complete separation combinatorial reference', () => {
  const data = parseResearchCsv('v,g\n1,A\n2,A\n3,A\n4,B\n5,B\n6,B');
  const r = researchMannWhitney(data, 'v', 'g', { minimumCellSize: 1 });
  assert.equal(r.available, true);
  assert.equal(r.statistic, 0);
  assert.equal(r.secondU, 9);
  assert.equal(r.rankBiserial, -1);
  assert.equal(r.pValue, 0.1); // two extreme allocations among C(6,3)=20
  assert.equal(r.method, 'exact-two-sided');
});

test('Mann–Whitney ties use average ranks without unsupported inference', () => {
  const r = researchMannWhitney(parseResearchCsv('v,g\n1,A\n2,A\n2,B\n3,B'), 'v', 'g', { minimumCellSize: 1 });
  assert.equal(r.statistic, 0.5);
  assert.equal(r.hasTies, true);
  assert.equal(r.pValue, null);
  assert.equal(r.method, 'descriptive-only');
});

test('Mann–Whitney suppresses small groups and exports no labels', () => {
  const r = researchMannWhitney(parseResearchCsv('v,g\n1,privateA\n2,privateB'), 'v', 'g');
  assert.equal(r.suppressed, true);
  assert.doesNotMatch(exportResearchMannWhitneyCsv(r), /privateA|privateB/);
});

test('Mann–Whitney larger samples retain descriptive results only', () => {
  const data = { headers: ['v','g'], rows: Array.from({length: 22}, (_, i) => [String(i), i < 11 ? 'A' : 'B']) };
  const r = researchMannWhitney(data, 'v', 'g');
  assert.equal(r.statistic, 0);
  assert.equal(r.pValue, null);
});

test('exact Mann–Whitney matches SciPy 1.17.0 unequal-size and nonextreme references', () => {
  const cases = [
    [[1, 2, 7], [3, 4, 5, 6], 4, 0.6285714285714286],
    [[3, 5, 6, 9], [1, 2, 4, 7, 8], 13, 0.5555555555555556],
    [[1, 4, 7], [2, 3, 5, 6], 6, 1],
    [Array.from({ length: 10 }, (_, i) => i + 1), Array.from({ length: 10 }, (_, i) => i + 11), 0, 0.00001082508822446903],
  ];
  for (const [first, second, u, pValue] of cases) {
    const data = { headers: ['v', 'g'], rows: [...first.map(v => [String(v), 'A']), ...second.map(v => [String(v), 'B'])] };
    const r = researchMannWhitney(data, 'v', 'g', { minimumCellSize: 1 });
    assert.equal(r.statistic, u);
    assert.ok(Math.abs(r.pValue - pValue) < 1e-14);
    const swapped = { ...data, rows: data.rows.map(([v, g]) => [v, g === 'A' ? 'B' : 'A']) };
    const reverse = researchMannWhitney(swapped, 'v', 'g', { minimumCellSize: 1 });
    assert.equal(reverse.statistic, first.length * second.length - u);
    assert.ok(Math.abs(reverse.pValue - pValue) < 1e-14);
  }
});
