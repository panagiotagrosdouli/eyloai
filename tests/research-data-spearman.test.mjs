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
test('Spearman is not released for constant or suppressed pairs', () => {
  const data = parseResearchCsv('a,b\n1,3\n1,4\n1,5');
  const constant = compareResearchNumericColumns(data, 'a', 'b', { minimumCellSize: 1 });
  assert.equal(constant.available, false);
  assert.equal('spearmanRho' in constant, false);
  const hidden = compareResearchNumericColumns(parseResearchCsv('a,b\n1,1\n2,2\n3,3'), 'a', 'b', { minimumCellSize: 5 });
  assert.equal(hidden.available, false);
  assert.equal('spearmanRho' in hidden, false);
});
