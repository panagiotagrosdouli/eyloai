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
