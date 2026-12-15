export const FUNNEL_MAX_STUDIES = 100;
const Z95 = 1.959963984540054;
const unavailable = reason => ({ available: /** @type {const} */ (false), reason });

/** Descriptive funnel, not a statistical test or a publication-bias diagnosis. */
export function funnelPlotGeometry(studies, pooled, { confirmed = false } = {}) {
  if (confirmed !== true) return unavailable('Confirm study-level display first.');
  if (!Array.isArray(studies) || studies.length < 2 || studies.length > FUNNEL_MAX_STUDIES || pooled?.available !== true || pooled.studies !== studies.length || !Number.isFinite(pooled.effect)) return unavailable('Funnel plot requires a valid synthesis of 2–100 studies.');
  const rows = [];
  let maxSe = 0;
  for (const [index, study] of studies.entries()) {
    const { effect, se } = study || {};
    if (!Number.isFinite(effect) || !Number.isFinite(se) || !(se > 0)) return unavailable('Invalid study estimate or standard error.');
    maxSe = Math.max(maxSe, se);
    rows.push({ label: 'Study ' + (index + 1), effect, se });
  }
  const lower = pooled.effect - Z95 * maxSe, upper = pooled.effect + Z95 * maxSe;
  const min = Math.min(lower, ...rows.map(row => row.effect));
  const max = Math.max(upper, ...rows.map(row => row.effect));
  const width = max - min;
  if (![lower, upper, width].every(Number.isFinite) || !(lower < pooled.effect && pooled.effect < upper) || !(width > 0)) return unavailable('Funnel axis exceeds the supported numerical range.');
  const x = value => (value - min) / width;
  const points = rows.map(row => ({ ...row, x: x(row.effect), y: row.se / maxSe }));
  if (points.some(row => !Number.isFinite(row.x) || !Number.isFinite(row.y) || !(row.y > 0))) return unavailable('Study coordinates exceed the supported numerical range.');
  return { available: /** @type {const} */ (true), points, min, max, maxSe, center: pooled.effect, centerX: x(pooled.effect), lowerX: x(lower), upperX: x(upper) };
}
