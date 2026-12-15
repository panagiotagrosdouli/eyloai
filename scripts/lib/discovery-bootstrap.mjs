// Reproducible, query-level percentile bootstrap. No relevance is inferred.
const METRICS = ['precision_at_5', 'precision_at_10', 'ndcg_at_10', 'duplicate_rate_at_10'];
function generator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function quantile(sorted, p) {
  const index = (sorted.length - 1) * p;
  const lower = Math.floor(index);
  const fraction = index - lower;
  return sorted[lower] * (1 - fraction) + sorted[Math.ceil(index)] * fraction;
}
export function queryBootstrapIntervals(rows, { replicates = 2000, seed = 20261215 } = {}) {
  if (!Array.isArray(rows) || !rows.length || !Number.isInteger(replicates) || replicates < 100 || replicates > 10000 || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Invalid bootstrap inputs');
  const ids = new Set();
  for (const row of rows) {
    if (typeof row.id !== 'string' || !row.id || ids.has(row.id)) throw new Error('Unique query IDs required');
    ids.add(row.id);
    for (const metric of METRICS) if (!Number.isFinite(row[metric]) || row[metric] < 0 || row[metric] > 1 + 1e-12) throw new Error('Invalid metric: ' + metric);
  }
  const n = rows.length;
  const result = { method: 'query-level percentile bootstrap', confidence_level: 0.95, queries: n, replicates, seed, intervals: {}, limitation: 'Conditional on this labeled query pool; not population-level evidence, not adjusted for repeated comparisons or reviewer uncertainty. Small or nonrepresentative samples can yield misleading intervals.' };
  if (n < 2) {
    result.intervals = Object.fromEntries(METRICS.map(metric => [metric, null]));
    return result;
  }
  // Sorting makes deterministic draws independent of input row order.
  const ordered = [...rows].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const random = generator(seed);
  const draws = METRICS.map(() => []);
  for (let b = 0; b < replicates; b++) {
    const sums = METRICS.map(() => 0);
    for (let i = 0; i < n; i++) {
      const row = ordered[Math.floor(random() * n)];
      for (let j = 0; j < METRICS.length; j++) sums[j] += row[METRICS[j]];
    }
    for (let j = 0; j < METRICS.length; j++) draws[j].push(sums[j] / n);
  }
  for (let j = 0; j < METRICS.length; j++) {
    const values = draws[j].sort((a, b) => a - b);
    result.intervals[METRICS[j]] = { lower: quantile(values, 0.025), upper: quantile(values, 0.975) };
  }
  return result;
}
