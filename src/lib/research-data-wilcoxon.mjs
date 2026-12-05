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


/** Match two numeric CSV columns by row, never by independently filtered arrays. */
export function researchWilcoxon(dataset, firstColumn, secondColumn, options = {}) {
  const first = dataset?.headers?.indexOf(firstColumn) ?? -1;
  const second = dataset?.headers?.indexOf(secondColumn) ?? -1;
  if (first < 0 || second < 0 || first === second || !Array.isArray(dataset?.rows)
      || dataset.rows.length > DATA_LAB_LIMITS.rows) {
    return { available: false, reason: 'Choose two different numeric columns in a bounded dataset.' };
  }
  const parse = raw => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) && Number.isFinite(Number(raw)) ? Number(raw) : null;
  const differences = [];
  for (const row of dataset.rows) {
    const rawA = String(row?.[first] ?? '').trim();
    const rawB = String(row?.[second] ?? '').trim();
    const a = parse(rawA);
    const b = parse(rawB);
    if ((rawA && a === null) || (rawB && b === null)) return { available: false, reason: 'Both columns must contain numeric values or blanks.' };
    if (a === null || b === null) continue;
    const difference = a - b;
    if (!Number.isFinite(difference)) return { available: false, reason: 'A paired difference is outside the representable numeric range.' };
    differences.push(difference);
  }
  const result = wilcoxonSignedRank(differences, options);
  return result.available ? { ...result, firstColumn, secondColumn, skipped: dataset.rows.length - differences.length } : result;
}

export function exportResearchWilcoxonCsv(result) {
  const rows = [['Statistic', 'Value']];
  if (result?.available && result.kind === 'wilcoxon-signed-rank') {
    rows.push(['Method', 'Wilcoxon signed-rank (first minus second)'], ['First variable', result.firstColumn], ['Second variable', result.secondColumn],
      ['Complete pairs', result.completePairs], ['Nonzero pairs', result.nonzeroPairs], ['Excluded rows', result.skipped],
      ['Minimum cell size (k)', result.minimumCellSize], ['Zero differences', result.zeroCount], ['Tied magnitudes', result.hasTies ? 'Yes' : 'No'],
      ['Statistic', result.statistic], ['Positive rank sum', result.positiveRankSum], ['Negative rank sum', result.negativeRankSum],
      ['Signed rank-biserial', result.rankBiserial], ['Inference', result.method], ['Exact two-sided p-value', result.pValue],
      ['Assumptions (not tested)', result.assumptions.join('; ')], ['Anonymity', 'Aggregate-only output does not guarantee anonymity']);
  } else rows.push(['Status', 'Unavailable or suppressed'], ['Reason', result?.reason || 'No result available.']);
  return rows.map(row => row.map(value => {
    const text = value == null ? '' : String(value);
    const safe = typeof value !== 'number' && /^[\s\uFEFF]*[=+@\t\r\n-]/u.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
}
