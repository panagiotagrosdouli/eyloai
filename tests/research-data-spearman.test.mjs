import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResearchCsv, compareResearchNumericColumns, exportResearchDataComparisonCsv } from '../src/lib/research-data.mjs';

test('Spearman identifies nonlinear monotonic and reversed associations', () => {
  const data = parseResearchCsv('a,b\n1,1\n2,4\n3,9\n4,16\n5,25');
  const r = compareResearchNumericColumns(data, 'a', 'b', { minimumCellSize: 1 });
  assert.equal(r.available, true);
  assert.equal(r.spearmanRho, 1);
  assert.ok(r.pearsonR < 1);
  const reverse = compareResearchNumericColumns(parseResearchCsv('a,b\n1,9\n2,4\n3,1'), 'a', 'b', { minimumCellSize: 1 });
  assert.equal(reverse.spearmanRho, -1);
});
test('Spearman uses average ranks for ties and excludes incomplete rows', () => {
  const data = parseResearchCsv('a,b\n1,4\n2,1\n2,2\n3,3\n,5');
  const r = compareResearchNumericColumns(data, 'a', 'b', { minimumCellSize: 1 });
  // Average ranks x=[1,2.5,2.5,4], y=[4,1,2,3].
  assert.ok(Math.abs(r.spearmanRho - (-1.5 / Math.sqrt(4.5 * 5))) < 1e-12);
  assert.equal(r.pairs, 4);
  assert.equal(r.incomplete, 1);
  assert.match(exportResearchDataComparisonCsv(r), /Spearman rank correlation/);
});

test('Kendall tau-b uses tie correction and matches SciPy 1.17 references', () => {
  const tiedX = compareResearchNumericColumns(parseResearchCsv('a,b\n1,4\n2,1\n2,2\n3,3'), 'a', 'b', { minimumCellSize: 1 });
  assert.ok(Math.abs(tiedX.kendallTauB - (-0.18257418583505539)) < 1e-12);
  const tiesInBoth = compareResearchNumericColumns(parseResearchCsv('a,b\n1,2\n1,1\n2,1\n3,3'), 'a', 'b', { minimumCellSize: 1 });
  assert.ok(Math.abs(tiesInBoth.kendallTauB - 0.4) < 1e-12);
  assert.match(exportResearchDataComparisonCsv(tiedX), /Kendall rank correlation \(tau-b\)/);
});

test('Kendall tau-b detects strict monotone order and excludes incomplete rows', () => {
  const increasing = compareResearchNumericColumns(parseResearchCsv('a,b\n1,1\n2,4\n3,9\n4,16\n,25'), 'a', 'b', { minimumCellSize: 1 });
  assert.equal(increasing.kendallTauB, 1);
  assert.equal(increasing.pairs, 4);
  assert.equal(increasing.incomplete, 1);
  const decreasing = compareResearchNumericColumns(parseResearchCsv('a,b\n1,4\n2,3\n3,2\n4,1'), 'a', 'b', { minimumCellSize: 1 });
  assert.equal(decreasing.kendallTauB, -1);
});

test('Spearman is not released for constant or suppressed pairs', () => {
  const data = parseResearchCsv('a,b\n1,3\n1,4\n1,5');
  const constant = compareResearchNumericColumns(data, 'a', 'b', { minimumCellSize: 1 });
  assert.equal(constant.available, false);
  assert.equal('spearmanRho' in constant, false);
  assert.equal('kendallTauB' in constant, false);
  const hidden = compareResearchNumericColumns(parseResearchCsv('a,b\n1,1\n2,2\n3,3'), 'a', 'b', { minimumCellSize: 5 });
  assert.equal(hidden.available, false);
  assert.equal('spearmanRho' in hidden, false);
  assert.equal('kendallTauB' in hidden, false);
});
