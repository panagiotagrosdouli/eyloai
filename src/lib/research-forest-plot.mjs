const Z = new Map([[0.90, 1.6448536269514722], [0.95, 1.959963984540054], [0.99, 2.5758293035489004]]);
export const FOREST_MAX_STUDIES = 100;
const unavailable = reason => ({ available: /** @type {const} */ (false), reason });

/** Local study intervals only; caller must explicitly confirm study-level display. */
export function forestPlotGeometry(studies, pooled, { confirmed = false } = {}) {
  if (!confirmed) return unavailable('Confirm study-level display first.');
  if (!Array.isArray(studies) || studies.length < 2 || studies.length > FOREST_MAX_STUDIES || pooled?.available !== true || pooled.studies !== studies.length) return unavailable('Forest plot requires a valid synthesis of 2–100 studies.');
  const z = Z.get(pooled.confidenceLevel);
  if (z === undefined || ![pooled.effect, pooled.lower, pooled.upper].every(Number.isFinite) || !(pooled.lower < pooled.effect && pooled.effect < pooled.upper)) return unavailable('Invalid pooled interval.');
  const intervals = [];
  for (const [i, study] of studies.entries()) {
    const { effect, se } = study || {};
    const lower = effect - z * se, upper = effect + z * se;
    if (![effect, se, lower, upper].every(Number.isFinite) || !(se > 0) || !(lower < effect && effect < upper)) return unavailable('A study interval exceeds the supported numerical range.');
    intervals.push({ label: 'Study ' + (i + 1), effect, lower, upper });
  }
  const summary = { label: 'Pooled', effect: pooled.effect, lower: pooled.lower, upper: pooled.upper };
  const min = Math.min(summary.lower, ...intervals.map(row => row.lower));
  const max = Math.max(summary.upper, ...intervals.map(row => row.upper));
  const width = max - min;
  if (!Number.isFinite(width) || !(width > 0)) return unavailable('Forest plot axis exceeds the supported numerical range.');
  const position = value => (value - min) / width;
  const points = [...intervals, summary].map(row => ({ ...row, x: position(row.effect), xLower: position(row.lower), xUpper: position(row.upper) }));
  if (points.some(row => ![row.x, row.xLower, row.xUpper].every(Number.isFinite) || !(row.xLower < row.x && row.x < row.xUpper))) return unavailable('Forest plot intervals cannot be distinguished on the common axis.');
  return { available: /** @type {const} */ (true), points, min, max, confidenceLevel: pooled.confidenceLevel };
}
