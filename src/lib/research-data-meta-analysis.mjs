const Z = new Map([[0.90, 1.6448536269514722], [0.95, 1.959963984540054], [0.99, 2.5758293035489004]]);
const unavailable = reason => ({ available: /** @type {const} */ (false), reason });
function number(value) {
  const text = String(value ?? '').trim();
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : NaN;
}

/** Common-effect inverse-variance synthesis of independent study estimates. */
export function researchCommonEffectMetaAnalysis(dataset, studyColumn, effectColumn, seColumn, { confidenceLevel = 0.95, minimumCellSize = 5, confirmed = false } = {}) {
  if (confirmed !== true) return unavailable('Confirm independent studies and a common effect scale first.');
  const z = Z.get(confidenceLevel);
  if (z === undefined || ![1, 3, 5, 10].includes(minimumCellSize)) return unavailable('Invalid analysis settings.');
  const headers = dataset?.headers, rows = dataset?.rows;
  if (!Array.isArray(headers) || !Array.isArray(rows) || rows.length > 10000 || new Set([studyColumn, effectColumn, seColumn]).size !== 3) return unavailable('Choose three distinct study, effect and standard-error columns.');
  const indices = [studyColumn, effectColumn, seColumn].map(name => headers.indexOf(name));
  if (indices.some(index => index < 0)) return unavailable('Choose three existing columns.');
  if (rows.length < Math.max(2, minimumCellSize)) return unavailable('Too few studies for the selected disclosure threshold (minimum two).');
  const studies = new Set();
  const values = [];
  let minimumSe = Infinity;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== headers.length) return unavailable('Malformed dataset.');
    const id = String(row[indices[0]] ?? '').trim().toLowerCase();
    const effect = number(row[indices[1]]), se = number(row[indices[2]]);
    if (!id || studies.has(id)) return unavailable('Every row must have a unique nonempty study identifier; duplicates are not silently combined.');
    if (!Number.isFinite(effect) || !Number.isFinite(se) || se <= 0) return unavailable('All effects must be finite and standard errors strictly positive. No rows were silently omitted.');
    studies.add(id);
    values.push({ effect, se });
    minimumSe = Math.min(minimumSe, se);
  }
  let sum = 0, pooled = 0;
  // Scale weights by the smallest standard error to avoid squaring huge weights.
  for (const { effect, se } of values) {
    const weight = (minimumSe / se) ** 2;
    if (!(weight > 0)) return unavailable('Study weights exceed the supported numerical range.');
    sum += weight;
    pooled += (effect - pooled) * (weight / sum);
  }
  const standardError = minimumSe / Math.sqrt(sum);
  const halfWidth = z * standardError;
  let q = 0;
  for (const { effect, se } of values) q += ((effect - pooled) / se) ** 2;
  const df = rows.length - 1;
  const lower = pooled - halfWidth, upper = pooled + halfWidth;
  if (![pooled, standardError, lower, upper, q].every(Number.isFinite) || !(standardError > 0) || !(lower < upper)) return unavailable('The synthesis exceeds the supported numerical range.');
  return {
    available: /** @type {const} */ (true), method: 'Common-effect inverse-variance meta-analysis', studies: rows.length,
    effect: pooled, standardError, confidenceLevel, lower, upper, q, df,
    iSquared: q > 0 ? Math.max(0, (q - df) / q) * 100 : 0,
    limitation: 'Assumes independent estimates of one common effect on the same scale. Normal approximation; Q and I-squared are descriptive and can be unreliable with few studies. No random-effects model, publication-bias assessment, or scientific eligibility verification. Aggregate output is not guaranteed anonymous.',
  };
}
