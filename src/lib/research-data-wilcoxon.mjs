import { DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE, DATA_LAB_DISCLOSURE_THRESHOLDS, DATA_LAB_LIMITS } from './research-data.mjs';

/**
 * Wilcoxon signed-rank statistics for already matched, finite numeric differences.
 * Uses the Wilcox convention (zero differences excluded); exact inference is
 * intentionally limited to <=20 differences with neither zeros nor tied magnitudes.
 * Reference: https://docs.scipy.org/doc/scipy-1.17.0/reference/generated/scipy.stats.wilcoxon.html
 */
export function wilcoxonSignedRank(differences, { minimumCellSize = DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE } = {}) {
  if (!DATA_LAB_DISCLOSURE_THRESHOLDS.includes(minimumCellSize)) throw new RangeError('Unsupported minimum cell size.');
  if (!Array.isArray(differences) || differences.length > DATA_LAB_LIMITS.rows
    || differences.some(value => typeof value !== 'number' || !Number.isFinite(value))) {
    return { available: false, reason: 'Provide a bounded array of finite paired differences.' };
  }
  if (differences.length < minimumCellSize) return { available: false, suppressed: true, reason: 'Complete pairs are below the selected minimum cell size.' };
  const nonzero = differences.filter(value => value !== 0);
  if (nonzero.length < minimumCellSize) return { available: false, suppressed: true, reason: 'Nonzero paired differences are below the selected minimum cell size.' };
  const ordered = nonzero.map(value => ({ magnitude: Math.abs(value), positive: value > 0 }))
    .sort((a, b) => a.magnitude < b.magnitude ? -1 : a.magnitude > b.magnitude ? 1 : 0);
  let positiveRankSum = 0;
  let negativeRankSum = 0;
  let hasTies = false;
  for (let start = 0; start < ordered.length;) {
    let end = start + 1;
    while (end < ordered.length && ordered[end].magnitude === ordered[start].magnitude) end += 1;
    if (end - start > 1) hasTies = true;
    const rank = (start + 1 + end) / 2;
    for (let i = start; i < end; i += 1) {
      if (ordered[i].positive) positiveRankSum += rank;
      else negativeRankSum += rank;
    }
    start = end;
  }
  const statistic = Math.min(positiveRankSum, negativeRankSum);
  const totalRank = positiveRankSum + negativeRankSum;
  const zeroCount = differences.length - nonzero.length;
  let pValue = null;
  if (!hasTies && zeroCount === 0 && nonzero.length <= 20) {
    // All 2^n assignments of signs are equally likely under the symmetric null.
    // Counts fit exactly in a Float64Array at the explicit n <= 20 bound.
    const counts = new Float64Array(totalRank + 1);
    counts[0] = 1;
    for (let rank = 1; rank <= nonzero.length; rank += 1) {
      for (let sum = totalRank; sum >= rank; sum -= 1) counts[sum] += counts[sum - rank];
    }
    let lowerTail = 0;
    for (let sum = 0; sum <= statistic; sum += 1) lowerTail += counts[sum];
    pValue = Math.min(1, 2 * lowerTail / 2 ** nonzero.length);
  }
  return {
    available: true, kind: 'wilcoxon-signed-rank', completePairs: differences.length,
    nonzeroPairs: nonzero.length, minimumCellSize, zeroCount, hasTies,
    statistic, positiveRankSum, negativeRankSum,
    rankBiserial: (positiveRankSum - negativeRankSum) / totalRank,
    pValue, method: pValue === null ? 'descriptive-only' : 'exact-two-sided',
    assumptions: ['Correctly matched pairs; differences are independent across pairs.', 'The null distribution of differences is symmetric about zero.', 'Exact inference here requires distinct absolute nonzero differences and no zeros.'],
  };
}
