import gammaInc from '@stdlib/math-base-special-gammainc';
import { DATA_LAB_CONFIDENCE_LEVELS, DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE } from './research-data.mjs';

const MAX_PREDICTORS = 10;
const MAX_ITERATIONS = 100;
const CONVERGENCE_TOLERANCE = 1e-9;
const MAX_COEFFICIENT_MAGNITUDE = 25;

function finiteNumber(value) {
  const text = String(value ?? '').trim();
  if (!text || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function logistic(eta) {
  if (eta >= 0) {
    const tail = Math.exp(-eta);
    return 1 / (1 + tail);
  }
  const head = Math.exp(eta);
  return head / (1 + head);
}

function logLikelihood(rows, coefficients) {
  let total = 0;
  for (const { x, y } of rows) {
    const eta = x.reduce((sum, value, index) => sum + value * coefficients[index], 0);
    if (!Number.isFinite(eta)) return -Infinity;
    total += y ? -Math.log1p(Math.exp(-eta)) : -Math.log1p(Math.exp(eta));
  }
  return total;
}

function solveLinearSystem(matrix, vector) {
  const size = vector.length;
  const augmented = matrix.map((row, index) => [...row, vector[index]]);
  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) pivot = row;
    }
    const pivotValue = augmented[pivot][column];
    if (!Number.isFinite(pivotValue) || Math.abs(pivotValue) <= Number.EPSILON * 64) return null;
    [augmented[column], augmented[pivot]] = [augmented[pivot], augmented[column]];
    for (let index = column; index <= size; index += 1) augmented[column][index] /= pivotValue;
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = augmented[row][column];
      for (let index = column; index <= size; index += 1) augmented[row][index] -= factor * augmented[column][index];
    }
  }
  return augmented.map(row => row[size]);
}

function invertMatrix(matrix) {
  const size = matrix.length;
  const columns = Array.from({ length: size }, (_, index) => solveLinearSystem(matrix, Array.from({ length: size }, (_, row) => row === index ? 1 : 0)));
  if (columns.some(column => !column)) return null;
  return Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, column) => columns[column][row]));
}

function informationAndGradient(rows, coefficients) {
  const size = coefficients.length;
  const information = Array.from({ length: size }, () => new Array(size).fill(0));
  const gradient = new Array(size).fill(0);
  for (const { x, y } of rows) {
    const eta = x.reduce((sum, value, index) => sum + value * coefficients[index], 0);
    const probability = logistic(eta);
    const weight = probability * (1 - probability);
    if (!(weight > 0) || !Number.isFinite(weight)) continue;
    for (let row = 0; row < size; row += 1) {
      gradient[row] += x[row] * (y - probability);
      for (let column = 0; column < size; column += 1) information[row][column] += weight * x[row] * x[column];
    }
  }
  return { information, gradient };
}

function erf(value) {
  const sign = value < 0 ? -1 : 1;
  const x = Math.abs(value);
  const t = 1 / (1 + 0.3275911 * x);
  const polynomial = (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t);
  return sign * (1 - polynomial * Math.exp(-x * x));
}

function normalSurvival(value) {
  return Math.max(0, Math.min(1, 0.5 * (1 - erf(Math.abs(value) / Math.SQRT2))));
}

function inverseNormal(probability) {
  // Acklam's rational approximation; adequate for the supported 90/95/99% Wald intervals.
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  if (!(probability > 0 && probability < 1)) return null;
  if (probability < 0.02425) {
    const q = Math.sqrt(-2 * Math.log(probability));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (probability > 0.97575) return -inverseNormal(1 - probability);
  const q = probability - 0.5;
  const r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

function failure(reason, n = 0, skipped = 0, events = null, nonEvents = null, minimumCellSize = DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE) {
  return { available: false, suppressed: false, reason, n, skipped, events, nonEvents, minimumCellSize };
}

export function researchLogisticRegression(dataset, outcome, predictors, {
  minimumCellSize = DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE,
  confidenceLevel = 0.95,
} = {}) {
  if (!dataset || !Array.isArray(dataset.headers) || !Array.isArray(dataset.rows)
    || !dataset.headers.includes(outcome) || !Array.isArray(predictors)
    || predictors.length < 1 || predictors.length > MAX_PREDICTORS
    || new Set(predictors).size !== predictors.length || predictors.some(column => !dataset.headers.includes(column) || column === outcome)) {
    return failure(`Choose one binary outcome and 1–${MAX_PREDICTORS} distinct numeric predictors.`);
  }
  if (!Number.isInteger(minimumCellSize) || minimumCellSize < 1
    || !DATA_LAB_CONFIDENCE_LEVELS.includes(confidenceLevel)) return failure('The disclosure threshold or confidence level is invalid.');

  const outcomeIndex = dataset.headers.indexOf(outcome);
  const predictorIndexes = predictors.map(column => dataset.headers.indexOf(column));
  const complete = [];
  let skipped = 0;
  for (const row of dataset.rows) {
    const y = finiteNumber(row?.[outcomeIndex]);
    const values = predictorIndexes.map(index => finiteNumber(row?.[index]));
    if ((y !== 0 && y !== 1) || values.some(value => value === null)) { skipped += 1; continue; }
    complete.push({ y, values });
  }
  const events = complete.filter(row => row.y === 1).length;
  const nonEvents = complete.length - events;
  if (events < minimumCellSize || nonEvents < minimumCellSize) {
    return { ...failure('The event or non-event count is below the selected disclosure threshold.', complete.length, skipped, null, null, minimumCellSize), suppressed: true };
  }
  if (complete.length <= predictors.length + 1) return failure(`At least ${predictors.length + 2} complete observations are required to estimate this model.`, complete.length, skipped, events, nonEvents, minimumCellSize);

  const means = [];
  const scales = [];
  for (let column = 0; column < predictors.length; column += 1) {
    const values = complete.map(row => row.values[column]);
    const scale = values.reduce((maximum, value) => Math.max(maximum, Math.abs(value)), 0) || 1;
    const scaledMean = values.reduce((sum, value) => sum + value / scale, 0) / values.length;
    const variance = values.reduce((sum, value) => sum + ((value / scale) - scaledMean) ** 2, 0) / values.length;
    const sd = Math.sqrt(variance) * scale;
    if (!(sd > 0) || !Number.isFinite(sd)) return failure(`Predictor “${predictors[column]}” is constant or cannot be scaled.`, complete.length, skipped, events, nonEvents, minimumCellSize);
    means.push(scaledMean * scale);
    scales.push(sd);
  }
  const rows = complete.map(({ y, values }) => ({ y, x: [1, ...values.map((value, index) => (value - means[index]) / scales[index])] }));
  const nullProbability = events / complete.length;
  const nullLogLikelihood = complete.reduce((sum, row) => sum + (row.y ? Math.log(nullProbability) : Math.log1p(-nullProbability)), 0);
  let coefficients = new Array(predictors.length + 1).fill(0);
  coefficients[0] = Math.log(nullProbability / (1 - nullProbability));
  let currentLikelihood = logLikelihood(rows, coefficients);
  let converged = false;
  let iteration = 0;
  for (; iteration < MAX_ITERATIONS; iteration += 1) {
    const { information, gradient } = informationAndGradient(rows, coefficients);
    const step = solveLinearSystem(information, gradient);
    if (!step || step.some(value => !Number.isFinite(value))) return failure('Predictor information matrix is singular; check collinearity and sparse outcome patterns.', complete.length, skipped, events, nonEvents, minimumCellSize);
    let multiplier = 1;
    let proposed = null;
    let proposedLikelihood = -Infinity;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      proposed = coefficients.map((value, index) => value + multiplier * step[index]);
      proposedLikelihood = logLikelihood(rows, proposed);
      if (proposedLikelihood >= currentLikelihood - 1e-12) break;
      multiplier /= 2;
    }
    if (proposedLikelihood < currentLikelihood - 1e-10 || !Number.isFinite(proposedLikelihood)) return failure('Maximum-likelihood fitting did not make stable progress; complete or quasi-complete separation may be present.', complete.length, skipped, events, nonEvents, minimumCellSize);
    coefficients = proposed;
    const maximumStep = Math.max(...step.map(value => Math.abs(value * multiplier)));
    const likelihoodChange = Math.abs(proposedLikelihood - currentLikelihood);
    currentLikelihood = proposedLikelihood;
    if (maximumStep < CONVERGENCE_TOLERANCE || likelihoodChange < CONVERGENCE_TOLERANCE) { converged = true; iteration += 1; break; }
  }
  if (!converged) return failure('The maximum-likelihood fit did not converge within 100 iterations; inspect sparse data and possible separation.', complete.length, skipped, events, nonEvents, minimumCellSize);
  if (coefficients.some(value => !Number.isFinite(value) || Math.abs(value) >= MAX_COEFFICIENT_MAGNITUDE)) return failure('The estimated coefficients indicate possible complete or quasi-complete separation; finite maximum-likelihood estimates are not reported.', complete.length, skipped, events, nonEvents, minimumCellSize);

  const { information } = informationAndGradient(rows, coefficients);
  const covarianceScaled = invertMatrix(information);
  if (!covarianceScaled) return failure('The fitted information matrix is singular; uncertainty estimates cannot be reported.', complete.length, skipped, events, nonEvents, minimumCellSize);
  const transform = Array.from({ length: predictors.length + 1 }, () => new Array(predictors.length + 1).fill(0));
  transform[0][0] = 1;
  for (let index = 0; index < predictors.length; index += 1) {
    transform[0][index + 1] = -means[index] / scales[index];
    transform[index + 1][index + 1] = 1 / scales[index];
  }
  const rawCoefficients = transform.map(row => row.reduce((sum, value, index) => sum + value * coefficients[index], 0));
  const covariance = transform.map((row, i) => transform.map((_, j) => {
    let result = 0;
    for (let a = 0; a < transform.length; a += 1) for (let b = 0; b < transform.length; b += 1) result += transform[i][a] * covarianceScaled[a][b] * transform[j][b];
    return result;
  }));
  if (covariance.some((row, index) => !Number.isFinite(row[index]) || row[index] < 0)) return failure('The covariance estimate was not finite; uncertainty cannot be reported.', complete.length, skipped, events, nonEvents, minimumCellSize);
  const zCritical = inverseNormal(0.5 + confidenceLevel / 2);
  if (!Number.isFinite(zCritical)) return failure('The confidence interval could not be calculated.', complete.length, skipped, events, nonEvents, minimumCellSize);
  const coefficientsResult = ['Intercept', ...predictors].map((label, index) => {
    const estimate = rawCoefficients[index];
    const standardError = Math.sqrt(covariance[index][index]);
    const zStatistic = estimate / standardError;
    const pValue = 2 * normalSurvival(zStatistic);
    const lower = estimate - zCritical * standardError;
    const upper = estimate + zCritical * standardError;
    return { label, estimate, standardError, zStatistic, pValue, confidenceInterval: { level: confidenceLevel, lower, upper }, oddsRatio: Math.exp(estimate), oddsRatioInterval: { lower: Math.exp(lower), upper: Math.exp(upper) } };
  });
  if (coefficientsResult.some(row => !Number.isFinite(row.estimate) || !Number.isFinite(row.standardError) || !Number.isFinite(row.pValue) || !Number.isFinite(row.oddsRatioInterval.upper))) return failure('A coefficient or odds-ratio interval was outside the representable range.', complete.length, skipped, events, nonEvents, minimumCellSize);

  const likelihoodRatio = Math.max(0, 2 * (currentLikelihood - nullLogLikelihood));
  const likelihoodRatioPValue = gammaInc(likelihoodRatio / 2, predictors.length / 2, true, true);
  const predicted = rows.map(row => logistic(row.x.reduce((sum, value, index) => sum + value * coefficients[index], 0)));
  const brierScore = predicted.reduce((sum, probability, index) => sum + (probability - complete[index].y) ** 2, 0) / complete.length;
  const eventsPerPredictor = Math.min(events, nonEvents) / predictors.length;
  return {
    available: true, method: 'Binary logistic regression (maximum-likelihood IRLS)', outcome, predictors,
    eventCode: '1', referenceCode: '0', n: complete.length, skipped, events, nonEvents,
    degreesOfFreedom: predictors.length, iterations: iteration, converged,
    logLikelihood: currentLikelihood, nullLogLikelihood,
    likelihoodRatio, likelihoodRatioPValue,
    mcfaddenPseudoRSquared: 1 - currentLikelihood / nullLogLikelihood,
    aic: 2 * (predictors.length + 1) - 2 * currentLikelihood,
    brierScore, eventsPerPredictor,
    diagnostics: {
      convergence: { available: true, passed: converged, iterations: iteration },
      eventBalance: { available: true, passed: events >= 10 && nonEvents >= 10, events, nonEvents, minimumPerClassForScreen: 10 },
      eventsPerPredictor: { available: true, passed: eventsPerPredictor >= 10, value: eventsPerPredictor, screenThreshold: 10 },
      separation: { available: true, passed: true, note: 'No extreme coefficient or convergence warning detected; this screen cannot rule out every form of separation.' },
      linearityInLogit: { available: false, reason: 'Linearity of continuous predictors in the logit is not tested; inspect model specification and residual diagnostics.' },
      independence: { available: false, reason: 'Independence is a study-design assumption and is not tested from the CSV.' },
      calibration: { available: false, reason: 'No external or held-out calibration assessment is performed; the reported Brier score is in-sample.' },
    },
    coefficients: coefficientsResult,
    assumptions: ['The outcome must be coded 0/1; code 1 is the event.', 'Observations are assumed independent; independence is not tested.', 'The log odds are assumed linear in each included numeric predictor; this assumption is not tested.', 'Complete or quasi-complete separation can make ordinary maximum-likelihood estimates unreliable; failed or extreme fits are withheld.', 'Wald intervals and p-values and the likelihood-ratio reference are asymptotic. Coefficient p-values are unadjusted across predictors.', 'The in-sample Brier score is not a validation estimate. No hold-out or cross-validation is performed.', 'Complete-case analysis is used; missing or non-binary outcome rows are excluded.', 'The model estimates associations conditional on included predictors; it does not establish causation.'],
  };
}

export function exportResearchLogisticReport(result, { datasetFingerprint = null } = {}) {
  if (!result?.available || !Array.isArray(result.coefficients) || typeof result.outcome !== 'string') throw new Error('A successful logistic regression result is required for export.');
  return JSON.stringify({
    schema: 'eylo-research-logistic-report/v1',
    method: result.method,
    input: { outcome: result.outcome, eventCode: result.eventCode, referenceCode: result.referenceCode, predictors: result.predictors, completeCases: result.n, skippedRows: result.skipped, datasetFingerprint: typeof datasetFingerprint === 'string' && /^[a-f0-9]{64}$/i.test(datasetFingerprint) ? datasetFingerprint : null },
    fit: { logLikelihood: result.logLikelihood, nullLogLikelihood: result.nullLogLikelihood, likelihoodRatio: result.likelihoodRatio, likelihoodRatioPValue: result.likelihoodRatioPValue, degreesOfFreedom: result.degreesOfFreedom, mcfaddenPseudoRSquared: result.mcfaddenPseudoRSquared, aic: result.aic, brierScoreInSample: result.brierScore },
    outcomeCounts: { events: result.events, nonEvents: result.nonEvents },
    diagnostics: result.diagnostics,
    coefficients: result.coefficients,
    assumptions: result.assumptions,
    limitations: ['This report contains aggregate model output only and no source rows or fitted values.', 'Aggregate results and dataset fingerprints do not guarantee anonymity.', 'No independent dataset or hosted researcher acceptance was used to verify this analysis.'],
  }, null, 2);
}
