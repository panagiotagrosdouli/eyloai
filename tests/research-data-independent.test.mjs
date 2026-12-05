import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResearchCsv, independentResearchTTest, exportIndependentResearchTTestCsv } from '../src/lib/research-data.mjs';
const dataset = parseResearchCsv('value,group\n1,A\n2,A\n3,A\n4,B\n5,B\n6,B');
test('equal-sized equal-variance groups match analytical t reference for both methods', () => {
  for (const method of ['welch', 'student']) {
    const r = independentResearchTTest(dataset, 'value', 'group', { minimumCellSize: 1, method });
    assert.equal(r.available, true);
    assert.ok(Math.abs(r.statistic + 3 / Math.sqrt(2 / 3)) < 1e-12);
    assert.ok(Math.abs(r.df - 4) < 1e-12);
    assert.ok(Math.abs(r.pValue - 0.02131164112875672) < 1e-12);
    assert.ok(Math.abs(r.cohensD + 3) < 1e-12);
    assert.ok(r.confidenceInterval.upper < 0);
    assert.match(exportIndependentResearchTTestCsv(r), /Cohen's d/);
  }
});
test('Welch uses fractional degrees of freedom for unequal variation', () => {
  const r = independentResearchTTest(parseResearchCsv('v,g\n1,A\n2,A\n3,A\n2,B\n4,B\n6,B'), 'v', 'g', { minimumCellSize: 1 });
  assert.equal(r.available, true);
  assert.ok(Math.abs(r.df - 50 / 17) < 1e-12);
  assert.ok(Math.abs(r.statistic + 2 / Math.sqrt(5 / 3)) < 1e-12);
});
test('independent test rejects invalid groups and protects suppressed results', () => {
  const r = independentResearchTTest(dataset, 'value', 'group', { minimumCellSize: 4 });
  assert.equal(r.suppressed, true);
  assert.equal('n' in r, false);
  assert.equal('firstLabel' in r, false);
  assert.equal(independentResearchTTest(dataset, 'value', 'value').available, false);
  assert.equal(independentResearchTTest(parseResearchCsv('v,g\n1,A\n1,A\n2,B\n2,B'), 'v', 'g', { minimumCellSize: 1 }).available, false);
});
