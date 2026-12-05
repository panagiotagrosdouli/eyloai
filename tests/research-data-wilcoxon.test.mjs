import test from 'node:test';
import assert from 'node:assert/strict';
import { wilcoxonSignedRank, researchWilcoxon, exportResearchWilcoxonCsv } from '../src/lib/research-data-wilcoxon.mjs';

test('Wilcoxon exact two-sided values agree with SciPy 1.17.0 references', () => {
  const cases = [
    [[1, 2, 3], 0, 0.25],
    [[1, -2, 3, -4, 5], 6, 0.8125],
    [[-1, -2, 3, 4, 5, 6], 3, 0.15625],
    [Array.from({ length: 20 }, (_, i) => i + 1), 0, 0.0000019073486328125],
  ];
  for (const [differences, statistic, pValue] of cases) {
    const result = wilcoxonSignedRank(differences, { minimumCellSize: 1 });
    assert.equal(result.statistic, statistic);
    assert.equal(result.pValue, pValue);
    const reverse = wilcoxonSignedRank(differences.map(value => -value), { minimumCellSize: 1 });
    assert.equal(reverse.statistic, statistic);
    assert.equal(reverse.pValue, pValue);
    assert.equal(reverse.rankBiserial, -result.rankBiserial);
  }
});

test('Wilcoxon uses average ranks for tied magnitudes and excludes zeros', () => {
  const result = wilcoxonSignedRank([1, -1, 2, 0], { minimumCellSize: 1 });
  assert.equal(result.positiveRankSum, 4.5);
  assert.equal(result.negativeRankSum, 1.5);
  assert.equal(result.rankBiserial, 0.5);
  assert.equal(result.zeroCount, 1);
  assert.equal(result.hasTies, true);
  assert.equal(result.pValue, null);
  assert.equal(result.method, 'descriptive-only');
});

test('Wilcoxon suppresses insufficient complete or nonzero differences', () => {
  for (const differences of [[1, 2], [1, 0, 0, 0, 0], [0, 0, 0, 0, 0]]) {
    const result = wilcoxonSignedRank(differences);
    assert.equal(result.suppressed, true);
    assert.equal('completePairs' in result, false);
    assert.equal('statistic' in result, false);
  }
});

test('Wilcoxon large samples with distinct magnitudes are descriptive only', () => {
  const result = wilcoxonSignedRank(Array.from({ length: 21 }, (_, i) => i + 1));
  assert.equal(result.available, true);
  assert.equal(result.pValue, null);
  assert.equal(result.rankBiserial, 1);
});

test('Wilcoxon rejects invalid differences and unsupported disclosure thresholds', () => {
  for (const differences of [[NaN], [Infinity], ['1'], null, Array(10001).fill(1)]) {
    assert.equal(wilcoxonSignedRank(differences).available, false);
  }
  assert.throws(() => wilcoxonSignedRank([1], { minimumCellSize: 2 }), /minimum cell size/);
});


test('Wilcoxon dataset adapter preserves row pairing and skips incomplete pairs', () => {
  const dataset = { headers: ['before', 'after'], rows: [['2','1'], ['','900'], ['5','3'], ['100',''], ['7','4']] };
  const result = researchWilcoxon(dataset, 'before', 'after', { minimumCellSize: 1 });
  assert.equal(result.completePairs, 3);
  assert.equal(result.skipped, 2);
  assert.equal(result.statistic, 0);
  assert.equal(result.pValue, 0.25);
  assert.equal(result.rankBiserial, 1);
  assert.equal(researchWilcoxon(dataset, 'after', 'before', { minimumCellSize: 1 }).rankBiserial, -1);
});

test('Wilcoxon adapter rejects nonnumeric values, duplicate columns and overflow', () => {
  for (const rows of [[['oops','1']], [['0x10','1']], [['1e309','1']], [['1e308','-1e308']]]) {
    assert.equal(researchWilcoxon({ headers: ['a','b'], rows }, 'a', 'b', { minimumCellSize: 1 }).available, false);
  }
  assert.equal(researchWilcoxon({ headers: ['a'], rows: [['1']] }, 'a', 'a').available, false);
});

test('Wilcoxon aggregate export neutralizes formula headers and omits raw rows', () => {
  const result = researchWilcoxon({ headers: ['=1+1','@after'], rows: [['12345','12344'], ['23456','23454']] }, '=1+1', '@after', { minimumCellSize: 1 });
  const csv = exportResearchWilcoxonCsv(result);
  assert.ok(csv.includes("\"'=1+1\""));
  assert.ok(csv.includes("\"'@after\""));
  assert.ok(csv.includes('Exact two-sided p-value'));
  assert.doesNotMatch(csv, /12345|12344|23456|23454/);
});

test('Wilcoxon suppressed export omits column names and statistics', () => {
  const result = researchWilcoxon({ headers: ['privateA','privateB'], rows: [['2','1']] }, 'privateA', 'privateB');
  assert.equal(result.suppressed, true);
  assert.doesNotMatch(exportResearchWilcoxonCsv(result), /privateA|privateB|Positive rank sum/);
});

test('Wilcoxon descriptive output never substitutes a numerical p-value', () => {
  const result = researchWilcoxon({ headers: ['a','b'], rows: [['2','1'], ['3','2']] }, 'a','b', { minimumCellSize: 1 });
  assert.equal(result.pValue, null);
  assert.ok(exportResearchWilcoxonCsv(result).includes('"Exact two-sided p-value",""'));
});
