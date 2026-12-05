import test from 'node:test';
import assert from 'node:assert/strict';
import { wilcoxonSignedRank } from '../src/lib/research-data-wilcoxon.mjs';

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
