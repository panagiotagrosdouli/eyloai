import { fitPauleMandel } from './research-data-paule-mandel.mjs';

const Z = new Map([[0.90, 1.6448536269514722], [0.95, 1.959963984540054], [0.99, 2.5758293035489004]]);
const unavailable = reason => ({ available: /** @type {const} */ (false), reason });
function number(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string') return NaN;
  const text = value.trim();
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return NaN;
  const parsed = Number(text);
  // A nonzero decimal that underflows is not a measured zero effect.
  // Inspect the significand, not the exponent, to preserve exact zero.
  if (!Number.isFinite(parsed) || (parsed === 0 && /[1-9]/.test(text.split(/[eE]/)[0]))) return NaN;
  return parsed;
}

// An intentionally empty, manually completed study-level template. Never infer
// effects or standard errors from narrative result fields.
export function metaAnalysisInputTemplateCsv() {
  return 'study_id,effect,se,source_location\r\n';
}

/** Common-effect inverse-variance synthesis of independent study estimates. */
export function researchCommonEffectMetaAnalysis(dataset, studyColumn, effectColumn, seColumn, { confidenceLevel = 0.95, minimumCellSize = 5, confirmed = false, model = 'common' } = {}) {
  if (confirmed !== true) return unavailable('Confirm independent studies and a common effect scale first.');
  const z = Z.get(confidenceLevel);
  if (z === undefined || !['common', 'random-dl', 'random-pm'].includes(model) || ![1, 3, 5, 10].includes(minimumCellSize)) return unavailable('Invalid analysis settings.');
  const headers = dataset?.headers, rows = dataset?.rows;
  if (!Array.isArray(headers) || !Array.isArray(rows) || rows.length > 10000 || new Set([studyColumn, effectColumn, seColumn]).size !== 3) return unavailable('Choose three distinct study, effect and standard-error columns.');
  if (Array.from(headers).some(name => typeof name !== 'string' || !name.trim() || name !== name.trim()) || new Set(headers).size !== headers.length) return unavailable('Column names must be nonempty and unique. Resolve ambiguous headers before synthesis.');
  if ([studyColumn, effectColumn, seColumn].some(name => typeof name !== 'string' || !name)) return unavailable('Choose three existing columns.');
  const indices = [studyColumn, effectColumn, seColumn].map(name => headers.indexOf(name));
  if (indices.some(index => index < 0)) return unavailable('Choose three existing columns.');
  if (rows.length < Math.max(2, minimumCellSize)) return unavailable('Too few studies for the selected disclosure threshold (minimum two).');
  const studies = new Set();
  const values = [];
  let minimumSe = Infinity;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== headers.length) return unavailable('Malformed dataset.');
    const rawId = row[indices[0]];
    const id = typeof rawId === 'string' || (typeof rawId === 'number' && Number.isFinite(rawId)) ? String(rawId).trim().toLowerCase() : '';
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
  let standardError = minimumSe / Math.sqrt(sum);
  let q = 0;
  for (const { effect, se } of values) q += ((effect - pooled) / se) ** 2;
  const df = rows.length - 1;
  if (!Number.isFinite(q) || !Number.isFinite(pooled)) return unavailable('The synthesis exceeds the supported numerical range.');
  let tauSquared = null;
  if (model === 'random-dl') {
    // DerSimonian–Laird moment estimator. The weights here are proportional
    // to inverse variance; compute C without subtracting nearly equal sums.
    let cumulative = 0, pairs = 0;
    for (const { se } of values) {
      const w = (minimumSe / se) ** 2;
      pairs += w * cumulative;
      cumulative += w;
    }
    const scaledC = 2 * pairs / sum;
    if (!(scaledC > 0) || !Number.isFinite(scaledC)) return unavailable('Between-study variance is numerically unidentifiable.');
    const tau = minimumSe * Math.sqrt(Math.max(0, q - df) / scaledC);
    tauSquared = tau ** 2;
    if (!Number.isFinite(tauSquared) || (tau > 0 && tauSquared === 0)) return unavailable('Between-study variance exceeds the supported numerical range.');
    const smallestRandomSe = Math.hypot(minimumSe, tau);
    let randomSum = 0, randomMean = 0;
    for (const { effect, se } of values) {
      const weight = (smallestRandomSe / Math.hypot(se, tau)) ** 2;
      if (!(weight > 0) || !Number.isFinite(weight)) return unavailable('Random-effects weights exceed the supported numerical range.');
      randomSum += weight;
      randomMean += (effect - randomMean) * (weight / randomSum);
    }
    pooled = randomMean;
    standardError = smallestRandomSe / Math.sqrt(randomSum);
  } else if (model === 'random-pm') {
    const fit = fitPauleMandel(values);
    if (!fit) return unavailable('Paule–Mandel estimation did not converge within the supported numerical range.');
    tauSquared = fit.tauSquared;
    pooled = fit.effect;
    standardError = fit.standardError;
  }
  const halfWidth = z * standardError;
  const lower = pooled - halfWidth, upper = pooled + halfWidth;
  if (![pooled, standardError, lower, upper, q].every(Number.isFinite) || !(standardError > 0) || !(lower < pooled && pooled < upper)) return unavailable('The synthesis exceeds the supported numerical range.');
  return {
    available: /** @type {const} */ (true), method: model === 'random-pm' ? 'Random-effects meta-analysis (Paule–Mandel)' : model === 'random-dl' ? 'Random-effects meta-analysis (DerSimonian–Laird)' : 'Common-effect inverse-variance meta-analysis', model, tauSquared, studies: rows.length,
    effect: pooled, standardError, confidenceLevel, lower, upper, q, df,
    iSquared: q > 0 ? Math.max(0, (q - df) / q) * 100 : 0,
    limitation: model === 'random-pm' ? 'Assumes independent estimates on a common scale with exchangeable underlying effects. Paule–Mandel estimates nonnegative between-study variance using generalized Q. The plug-in normal interval ignores uncertainty in estimated heterogeneity; coverage can be poor with few studies. Q and I-squared shown refer to the common-effect weights. This primary normal interval is not a prediction interval. No REML or publication-bias assessment, or eligibility verification. Aggregate output is not guaranteed anonymous.' : model === 'random-dl' ? 'Assumes independent estimates on a common scale with exchangeable underlying effects. DerSimonian–Laird moment estimator and plug-in normal interval ignore uncertainty in estimated between-study variance; coverage can be poor with few studies. Q and I-squared refer to the common-effect weights. This primary normal interval is not a prediction interval. No REML, publication-bias assessment, or eligibility verification. Aggregate output is not guaranteed anonymous.' : 'Assumes independent estimates of one common effect on the same scale. Normal approximation; Q and I-squared are descriptive and can be unreliable with few studies. No publication-bias assessment or scientific eligibility verification. Aggregate output is not guaranteed anonymous.',
  };
}

/**
 * Optional modified Hartung–Knapp interval for a random-effects synthesis.
 * Uses max(1, generalized Q/(k−1)) to prevent shrinking the conventional
 * variance estimate. The t-quantile function is supplied by the existing
 * distribution library at the UI boundary.
 * @param {any} dataset
 * @param {string} studyColumn
 * @param {string} effectColumn
 * @param {string} seColumn
 * @param {{confidenceLevel?:number, minimumCellSize?:number, confirmed?:boolean, model?:string}} options
 * @param {((p:number,df:number)=>number)|null} tQuantile
 */
export function researchModifiedHartungKnapp(dataset, studyColumn, effectColumn, seColumn, options = {}, tQuantile = null) {
  if (!['random-dl', 'random-pm'].includes(options.model || '') || typeof tQuantile !== 'function') return unavailable('Modified Hartung–Knapp requires a random-effects model and a Student t quantile.');
  const fit = researchCommonEffectMetaAnalysis(dataset, studyColumn, effectColumn, seColumn, options);
  if (!fit.available) return unavailable(fit.reason);
  if (fit.tauSquared === null || !Number.isFinite(fit.tauSquared) || fit.tauSquared < 0) return unavailable('Between-study variance is unavailable.');
  const effectIndex = dataset.headers.indexOf(effectColumn), seIndex = dataset.headers.indexOf(seColumn);
  const tau = Math.sqrt(fit.tauSquared);
  let residualQ = 0;
  for (const row of dataset.rows) residualQ += ((number(row[effectIndex]) - fit.effect) / Math.hypot(number(row[seIndex]), tau)) ** 2;
  const scaleFactor = residualQ / fit.df;
  const adjustedFactor = Math.max(1, scaleFactor);
  const adjustedStandardError = fit.standardError * Math.sqrt(adjustedFactor);
  let critical;
  try { critical = tQuantile((1 + fit.confidenceLevel) / 2, fit.df); }
  catch { return unavailable('Student t critical value is unavailable.'); }
  const lower = fit.effect - critical * adjustedStandardError, upper = fit.effect + critical * adjustedStandardError;
  if (![residualQ, scaleFactor, adjustedStandardError, critical, lower, upper].every(Number.isFinite)
    || !(adjustedStandardError > 0) || !(critical > 0) || !(lower < fit.effect && fit.effect < upper)) return unavailable('Modified Hartung–Knapp interval exceeds the supported numerical range.');
  return {
    available: /** @type {const} */ (true), method: 'Modified Hartung–Knapp (variance factor floored at 1)',
    model: fit.model, studies: fit.studies, effect: fit.effect, tauSquared: fit.tauSquared,
    confidenceLevel: fit.confidenceLevel, df: fit.df, scaleFactor, adjustedFactor,
    standardError: adjustedStandardError, lower, upper,
    limitation: 'Supplementary t-based interval for the mean underlying random effect, not a prediction interval. Uses max(1, generalized Q/(k−1)); can be conservative, especially with very few studies. Does not verify independence, eligibility, or common scale, and does not guarantee nominal coverage. Aggregate results may be sensitive.',
  };
}

/** Approximate plug-in t prediction interval for a similar study's underlying
 * effect, using k−1 degrees of freedom (Cochrane Handbook 10.10.4.3).
 * Deliberately require at least five studies; this does not ensure calibration.
 * @param {any} dataset
 * @param {string} studyColumn
 * @param {string} effectColumn
 * @param {string} seColumn
 * @param {{confidenceLevel?:number, minimumCellSize?:number, confirmed?:boolean, model?:string}} options
 * @param {((p:number,df:number)=>number)|null} tQuantile
 */
export function researchMetaAnalysisPredictionInterval(dataset, studyColumn, effectColumn, seColumn, options = {}, tQuantile = null) {
  if (!['random-dl', 'random-pm'].includes(options.model || '') || typeof tQuantile !== 'function') return unavailable('Prediction interval requires a random-effects model and a Student t quantile.');
  const fit = researchCommonEffectMetaAnalysis(dataset, studyColumn, effectColumn, seColumn, options);
  if (!fit.available) return unavailable(fit.reason);
  if (fit.studies < 5) return unavailable('This approximate prediction interval requires at least five independent studies.');
  if (fit.tauSquared === null || !Number.isFinite(fit.tauSquared) || fit.tauSquared < 0) return unavailable('Between-study variance is unavailable.');
  const predictionScale = Math.hypot(Math.sqrt(fit.tauSquared), fit.standardError);
  let critical;
  try { critical = tQuantile((1 + fit.confidenceLevel) / 2, fit.df); }
  catch { return unavailable('Student t critical value is unavailable.'); }
  const lower = fit.effect - critical * predictionScale, upper = fit.effect + critical * predictionScale;
  if (![predictionScale, critical, lower, upper].every(Number.isFinite) || !(predictionScale > 0) || !(critical > 0) || !(lower < fit.effect && fit.effect < upper)) return unavailable('Prediction interval exceeds the supported numerical range.');
  return {
    available: /** @type {const} */ (true), method: 'Approximate random-effects prediction interval (plug-in t, k−1 df)',
    model: fit.model, studies: fit.studies, effect: fit.effect, tauSquared: fit.tauSquared,
    confidenceLevel: fit.confidenceLevel, df: fit.df, predictionScale, lower, upper,
    limitation: 'Describes the possible underlying effect in a similar study on the input scale (log scale for ratio measures), not a new observed estimate or a confidence interval for the mean. Uses the estimated between-study variance and conventional pooled standard error; not the modified Hartung–Knapp standard error. Assumes approximately normal exchangeable underlying effects; coverage can be poor with few studies or uncertain heterogeneity, including when estimated tau-squared is zero. No guarantee of nominal coverage or study eligibility.',
  };
}

/** Bounded, aggregate leave-one-study-out sensitivity on the original input scale.
 * No individual study IDs or omitted-study estimates are returned.
 * @param {any} dataset
 * @param {string} studyColumn
 * @param {string} effectColumn
 * @param {string} seColumn
 * @param {{confidenceLevel?:number, minimumCellSize?:number, confirmed?:boolean, model?:string}} options
 */
export function researchMetaAnalysisSensitivity(dataset, studyColumn, effectColumn, seColumn, options = {}) {
  const full = researchCommonEffectMetaAnalysis(dataset, studyColumn, effectColumn, seColumn, options);
  if (!full.available) return unavailable(full.reason);
  const threshold = options.minimumCellSize ?? 5;
  if (full.studies < Math.max(3, threshold + 1)) return unavailable('Leave-one-out requires at least three studies and every reduced analysis must meet the disclosure threshold.');
  if (full.studies > 100) return unavailable('Leave-one-out is limited to 100 studies in this browser.');
  let min = Infinity, max = -Infinity, maxAbsoluteShift = 0;
  for (let omitted = 0; omitted < dataset.rows.length; omitted++) {
    const reduced = researchCommonEffectMetaAnalysis({ headers: dataset.headers, rows: dataset.rows.filter((_, index) => index !== omitted) }, studyColumn, effectColumn, seColumn, options);
    if (!reduced.available) return unavailable('At least one reduced synthesis could not be calculated; no partial sensitivity summary is reported.');
    const shift = Math.abs(reduced.effect - full.effect);
    if (!Number.isFinite(shift)) return unavailable('Sensitivity exceeds the supported numerical range.');
    min = Math.min(min, reduced.effect);
    max = Math.max(max, reduced.effect);
    maxAbsoluteShift = Math.max(maxAbsoluteShift, shift);
  }
  return {
    available: /** @type {const} */ (true),
    analyses: full.studies, minimumEffect: min, maximumEffect: max, maxAbsoluteShift,
    limitation: 'The chosen model is refitted after each study is omitted. This is a descriptive influence check, not a significance test, publication-bias assessment, or basis for excluding studies. Even aggregate sensitivity results can reveal information about individual studies.',
  };
}

/** Descriptive funnel coordinates; only for explicitly approved local study-level display.
 * @param {any} dataset
 * @param {string} studyColumn
 * @param {string} effectColumn
 * @param {string} seColumn
 * @param {{confidenceLevel?:number, minimumCellSize?:number, confirmed?:boolean, model?:string, showStudyLevel?:boolean, showReferenceLimits?:boolean}} options
 */
export function researchFunnelPlot(dataset, studyColumn, effectColumn, seColumn, options = {}) {
  if (options.showStudyLevel !== true) return unavailable('Confirm individual study-level display first.');
  const fit = researchCommonEffectMetaAnalysis(dataset, studyColumn, effectColumn, seColumn, options);
  if (!fit.available) return unavailable(fit.reason);
  if (fit.studies < 10 || fit.studies > 100) return unavailable('This exploratory funnel plot requires 10–100 studies.');
  const effectIndex = dataset.headers.indexOf(effectColumn), seIndex = dataset.headers.indexOf(seColumn);
  const values = dataset.rows.map(row => ({ effect: number(row[effectIndex]), se: number(row[seIndex]) }));
  const observedMinimum = Math.min(fit.effect, ...values.map(row => row.effect));
  const observedMaximum = Math.max(fit.effect, ...values.map(row => row.effect));
  const maximumSe = Math.max(...values.map(row => row.se));
  const minimumSe = Math.min(...values.map(row => row.se));
  if (!(observedMaximum > observedMinimum) || minimumSe === maximumSe) return unavailable('Study effects and standard errors must span distinguishable ranges.');
  // Fixed nominal 95% normal reference lines, not a pooled CI or prediction interval.
  const multiplier = 1.96;
  const showReferenceLimits = options.showReferenceLimits === true;
  const lower = fit.effect - multiplier * maximumSe;
  const upper = fit.effect + multiplier * maximumSe;
  const minimumEffect = showReferenceLimits ? Math.min(observedMinimum, lower) : observedMinimum;
  const maximumEffect = showReferenceLimits ? Math.max(observedMaximum, upper) : observedMaximum;
  const span = maximumEffect - minimumEffect;
  if (!Number.isFinite(span) || !(span > 0) || (showReferenceLimits && (!(lower < fit.effect) || !(upper > fit.effect)))) return unavailable('Plot exceeds the supported numerical range.');
  const points = values.map(({ effect, se }, index) => ({ label: 'Study ' + (index + 1), effect, se, x: (effect - minimumEffect) / span, y: se / maximumSe }));
  if (points.some(row => !Number.isFinite(row.x) || !Number.isFinite(row.y) || !(row.y > 0))) return unavailable('Plot exceeds the supported numerical range.');
  return { available: /** @type {const} */ (true), points, minimumEffect, maximumEffect, maximumSe, referenceX: (fit.effect - minimumEffect) / span, referenceEffect: fit.effect, model: fit.model,
    referenceLimits: showReferenceLimits ? { multiplier, lower, upper, lowerX: (lower - minimumEffect) / span, upperX: (upper - minimumEffect) / span } : null,
    limitation: 'Exploratory plot only: asymmetry can arise from heterogeneity, study design, chance or selective reporting. Symmetry does not rule out publication bias. No formal test or bias adjustment is performed. Individual study values are sensitive and are not exported.' };
}
