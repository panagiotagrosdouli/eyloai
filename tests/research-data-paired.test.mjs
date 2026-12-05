import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResearchCsv, pairedResearchTTest, exportPairedResearchTTestCsv } from '../src/lib/research-data.mjs';

test('paired test uses within-row differences and matches reference values', () => {
  const data = parseResearchCsv('a,b\n3,2\n6,4\n9,6\n,1');
  const r = pairedResearchTTest(data, 'a', 'b', { minimumCellSize: 1 });
  assert.equal(r.available, true);
  assert.equal(r.count, 3);
  assert.equal(r.skipped, 1);
  assert.equal(r.degreesOfFreedom, 2);
  assert.ok(Math.abs(r.statistic - 3.464101615137755) < 1e-12);
  assert.ok(Math.abs(r.pValue - 0.07417990022744854) < 1e-12);
  assert.ok(Math.abs(r.confidenceInterval.lower + 0.48413771175033027) < 1e-12);
  assert.ok(Math.abs(r.cohensD - 2) < 1e-12);
  const reverse = pairedResearchTTest(data, 'b', 'a', { minimumCellSize: 1 });
  assert.ok(Math.abs(reverse.statistic + r.statistic) < 1e-12);
  assert.ok(Math.abs(reverse.pValue - r.pValue) < 1e-12);
});
test('paired test fails closed for invalid, constant and suppressed samples', () => {
  const data = parseResearchCsv('a,b\n3,2\n6,4\n9,6');
  const hidden = pairedResearchTTest(data, 'a', 'b', { minimumCellSize: 4 });
  assert.equal(hidden.suppressed, true);
  assert.equal('count' in hidden, false);
  assert.equal(pairedResearchTTest(data, 'a', 'a').available, false);
  assert.equal(pairedResearchTTest(parseResearchCsv('a,b\n3,2\n4,3'), 'a', 'b', { minimumCellSize: 1 }).available, false);
  assert.equal(pairedResearchTTest(parseResearchCsv('a,b\n3,x\n4,3'), 'a', 'b', { minimumCellSize: 1 }).available, false);
  assert.equal(pairedResearchTTest(parseResearchCsv('a,b\n1e308,-1e308\n4,3'), 'a', 'b', { minimumCellSize: 1 }).available, false);
});
test('paired CSV protects formula-like column names and exports aggregate results', () => {
  const data = parseResearchCsv('=a,b\n3,2\n6,4\n9,6');
  const r = pairedResearchTTest(data, '=a', 'b', { minimumCellSize: 1 });
  const csv = exportPairedResearchTTestCsv(r);
  assert.match(csv, /"'=a"/);
  assert.match(csv, /Cohen's dz/);
  assert.match(csv, /does not guarantee anonymity/);
  assert.ok(parseResearchCsv(csv).rows.every(row => row.length === 2));
});
