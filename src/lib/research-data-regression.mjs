import betaInc from '@stdlib/math-base-special-betainc';
import gammaInc from '@stdlib/math-base-special-gammainc';
import studentTCdf from '@stdlib/stats-base-dists-t-cdf';
import studentTQuantile from '@stdlib/stats-base-dists-t-quantile';
import { DATA_LAB_CONFIDENCE_LEVELS, DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE, DATA_LAB_LIMITS } from './research-data.mjs';

const MAX_PREDICTORS = 20;
const MIN_DIAGNOSTIC_SAMPLE = 21;

function valueOf(value) {
  const text = String(value ?? '').trim();
  if (!text || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function meanAndScale(values) {
  let scale = 0;
  for (const value of values) scale = Math.max(scale, Math.abs(value));
  if (scale === 0) return { scale: 0, meanScaled: 0 };
  let meanScaled = 0;
  values.forEach((value, index) => { meanScaled += ((value / scale) - meanScaled) / (index + 1); });
  return { scale, meanScaled };
}

function householderLeastSquares(matrix, response) {
  const rows = matrix.length;
  const columns = matrix[0]?.length || 0;
  const a = matrix.map(row => [...row]);
  const transformed = [...response];
  const tolerance = Number.EPSILON * Math.max(rows, columns) * 64;
  for (let column = 0; column < columns; column += 1) {
    let norm = 0;
    for (let row = column; row < rows; row += 1) norm = Math.hypot(norm, a[row][column]);
    if (!Number.isFinite(norm) || norm <= tolerance) return null;
    const alpha = a[column][column] < 0 ? norm : -norm;
    const vector = [];
    for (let row = column; row < rows; row += 1) vector.push(a[row][column]);
    vector[0] -= alpha;
    const normSquared = vector.reduce((sum, value) => sum + value * value, 0);
    if (!(normSquared > 0) || !Number.isFinite(normSquared)) return null;
    for (let target = column; target < columns; target += 1) {
      let dot = 0;
      for (let row = column; row < rows; row += 1) dot += vector[row - column] * a[row][target];
      const factor = 2 * dot / normSquared;
      for (let row = column; row < rows; row += 1) a[row][target] -= factor * vector[row - column];
    }
    let responseDot = 0;
    for (let row = column; row < rows; row += 1) responseDot += vector[row - column] * transformed[row];
    const responseFactor = 2 * responseDot / normSquared;
    for (let row = column; row < rows; row += 1) transformed[row] -= responseFactor * vector[row - column];
    a[column][column] = alpha;
    for (let row = column + 1; row < rows; row += 1) a[row][column] = 0;
  }

  const coefficients = new Array(columns).fill(0);
  for (let row = columns - 1; row >= 0; row -= 1) {
    let value = transformed[row];
    for (let column = row + 1; column < columns; column += 1) value -= a[row][column] * coefficients[column];
    if (Math.abs(a[row][row]) <= tolerance) return null;
    coefficients[row] = value / a[row][row];
  }

  const inverseR = Array.from({ length: columns }, () => new Array(columns).fill(0));
  for (let target = 0; target < columns; target += 1) {
    for (let row = columns - 1; row >= 0; row -= 1) {
      let value = row === target ? 1 : 0;
      for (let column = row + 1; column < columns; column += 1) value -= a[row][column] * inverseR[column][target];
      inverseR[row][target] = value / a[row][row];
    }
  }
  const covarianceBase = Array.from({ length: columns }, (_, row) => Array.from({ length: columns }, (_, column) => {
    let value = 0;
    for (let index = 0; index < columns; index += 1) value += inverseR[row][index] * inverseR[column][index];
    return value;
  }));
  return { coefficients, covarianceBase };
}

function csvCell(value) {
  const text = value == null ? '' : String(value);
  const safe = typeof value !== 'number' && /^[\s\uFEFF]*[=+@\t\r\n-]/u.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function residualAssumptionDiagnostics(design, residuals, meanSquareError, n, predictorCount) {
  if (n < MIN_DIAGNOSTIC_SAMPLE) {
    const reason = `At least ${MIN_DIAGNOSTIC_SAMPLE} complete observations are required for these asymptotic diagnostics.`;
    return { normality: { available: false, reason }, heteroscedasticity: { available: false, reason } };
  }
  const standardized = residuals.map(value => value / Math.sqrt(meanSquareError));
  const mean = standardized.reduce((sum, value) => sum + value, 0) / n;
  const centered = standardized.map(value => value - mean);
  const moments = [2, 3, 4].map(power => centered.reduce((sum, value) => sum + value ** power, 0) / n);
  const variance = moments[0];
  if (!(variance > 0) || !moments.every(Number.isFinite)) {
    const reason = 'Residual moments are outside the supported numeric range.';
    return { normality: { available: false, reason }, heteroscedasticity: { available: false, reason } };
  }
  const skewness = moments[1] / variance ** 1.5;
  const kurtosis = moments[2] / variance ** 2;
  const skewY = skewness * Math.sqrt(((n + 1) * (n + 3)) / (6 * (n - 2)));
  const skewBetaSquared = 3 * (n ** 2 + 27 * n - 70) * (n + 1) * (n + 3)
    / ((n - 2) * (n + 5) * (n + 7) * (n + 9));
  const skewW = -1 + Math.sqrt(2 * (skewBetaSquared - 1));
  const skewDelta = 1 / Math.sqrt(0.5 * Math.log(skewW));
  const skewAlpha = Math.sqrt(2 / (skewW - 1));
  const skewRatio = (skewY === 0 ? 1 : skewY) / skewAlpha;
  const skewZ = skewDelta * Math.asinh(skewRatio);
  const kurtosisExpected = 3 * (n - 1) / (n + 1);
  const kurtosisVariance = 24 * n * (n - 2) * (n - 3) / ((n + 1) ** 2 * (n + 3) * (n + 5));
  const kurtosisX = (kurtosis - kurtosisExpected) / Math.sqrt(kurtosisVariance);
  const kurtosisSqrtBeta = 6 * (n ** 2 - 5 * n + 2) / ((n + 7) * (n + 9))
    * Math.sqrt((6 * (n + 3) * (n + 5)) / (n * (n - 2) * (n - 3)));
  const kurtosisA = 6 + (8 / kurtosisSqrtBeta) * (2 / kurtosisSqrtBeta + Math.sqrt(1 + 4 / kurtosisSqrtBeta ** 2));
  const kurtosisDenominator = 1 + kurtosisX * Math.sqrt(2 / (kurtosisA - 4));
  const kurtosisTerm2 = Math.sign(kurtosisDenominator) * Math.cbrt((1 - 2 / kurtosisA) / Math.abs(kurtosisDenominator));
  const kurtosisZ = (1 - 2 / (9 * kurtosisA) - kurtosisTerm2) / Math.sqrt(2 / (9 * kurtosisA));
  const normalityStatistic = skewZ ** 2 + kurtosisZ ** 2;
  const normalityPValue = Math.exp(-normalityStatistic / 2);

  const squaredResiduals = residuals.map(value => value * value);
  const squaredNormalization = meanAndScale(squaredResiduals);
  const auxiliaryResponse = squaredResiduals.map(value => value / squaredNormalization.scale - squaredNormalization.meanScaled);
  const auxiliaryDesign = design.map(row => [1, ...row]);
  const auxiliaryQr = squaredNormalization.scale ? householderLeastSquares(auxiliaryDesign, auxiliaryResponse) : null;
  if (!auxiliaryQr) {
    const reason = 'The auxiliary variance model is numerically unstable.';
    return { normality: { available: true, method: 'D’Agostino–Pearson K²', statistic: normalityStatistic, degreesOfFreedom: 2, pValue: normalityPValue, skewnessStatistic: skewZ, kurtosisStatistic: kurtosisZ }, heteroscedasticity: { available: false, reason } };
  }
  const fitted = auxiliaryDesign.map(row => row.reduce((sum, value, index) => sum + value * auxiliaryQr.coefficients[index], 0));
  const auxiliaryResiduals = auxiliaryResponse.map((value, index) => value - fitted[index]);
  const total = auxiliaryResponse.reduce((sum, value) => sum + value * value, 0);
  const residual = auxiliaryResiduals.reduce((sum, value) => sum + value * value, 0);
  if (!(total > 0) || !Number.isFinite(total) || !Number.isFinite(residual)) {
    const reason = 'The auxiliary variance model is outside the supported numeric range.';
    return { normality: { available: true, method: 'D’Agostino–Pearson K²', statistic: normalityStatistic, degreesOfFreedom: 2, pValue: normalityPValue, skewnessStatistic: skewZ, kurtosisStatistic: kurtosisZ }, heteroscedasticity: { available: false, reason } };
  }
  const auxiliaryRSquared = Math.max(0, Math.min(1, 1 - residual / total));
  const breuschPagan = n * auxiliaryRSquared;
  const breuschPaganPValue = gammaInc(breuschPagan / 2, predictorCount / 2, true, true);
  const resultNumbers = [skewness, kurtosis, skewZ, kurtosisZ, normalityStatistic, normalityPValue, auxiliaryRSquared, breuschPagan, breuschPaganPValue];
  if (!resultNumbers.every(Number.isFinite) || !(normalityPValue >= 0 && normalityPValue <= 1) || !(breuschPaganPValue >= 0 && breuschPaganPValue <= 1)) {
    const reason = 'Assumption diagnostic results exceed the supported numerical range.';
    return { normality: { available: false, reason }, heteroscedasticity: { available: false, reason } };
  }
  return {
    normality: { available: true, method: 'D’Agostino–Pearson K²', statistic: normalityStatistic, degreesOfFreedom: 2, pValue: normalityPValue, skewnessStatistic: skewZ, kurtosisStatistic: kurtosisZ },
    heteroscedasticity: { available: true, method: 'Breusch–Pagan LM (classical)', statistic: breuschPagan, degreesOfFreedom: predictorCount, pValue: breuschPaganPValue, auxiliaryRSquared },
  };
}

/** Ordinary least squares with an intercept, using centered/scaled predictors and Householder QR. */
export function researchLinearRegression(dataset, outcome, predictors, options = {}) {
  const minimumCellSize = Number(options.minimumCellSize ?? DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE);
  const confidenceLevel = Number(options.confidenceLevel ?? 0.95);
  const headers = Array.isArray(dataset?.headers) ? dataset.headers : [];
  const rows = Array.isArray(dataset?.rows) ? dataset.rows : [];
  const selected = Array.isArray(predictors) ? [...new Set(predictors)] : [];
  const yIndex = headers.indexOf(outcome);
  if (!Number.isInteger(minimumCellSize) || minimumCellSize < 1 || minimumCellSize > DATA_LAB_LIMITS.rows) return { available: false, reason: 'Choose a valid minimum cell size.' };
  if (!DATA_LAB_CONFIDENCE_LEVELS.includes(confidenceLevel)) return { available: false, reason: 'Choose a supported confidence level: 90%, 95%, or 99%.' };
  if (yIndex < 0 || !selected.length || selected.some(column => headers.indexOf(column) < 0 || column === outcome)) return { available: false, reason: 'Choose one numeric outcome and at least one different numeric predictor.' };
  if (selected.length > MAX_PREDICTORS) return { available: false, reason: `At most ${MAX_PREDICTORS} predictors are supported in one model.` };

  const predictorIndexes = selected.map(column => headers.indexOf(column));
  const complete = [];
  let skipped = 0;
  for (const row of rows) {
    const y = valueOf(row?.[yIndex]);
    const x = predictorIndexes.map(index => valueOf(row?.[index]));
    if (y === null || x.some(value => value === null)) skipped += 1;
    else complete.push({ y, x });
  }
  const parameterCount = selected.length + 1;
  if (complete.length < minimumCellSize) return { available: false, suppressed: true, reason: `Results are suppressed because the complete-case sample is below the selected minimum cell size (k=${minimumCellSize}).` };
  if (complete.length <= parameterCount) return { available: false, reason: `At least ${parameterCount + 1} complete observations are needed for ${selected.length} predictors and an intercept.` };

  const yValues = complete.map(row => row.y);
  const yNormalization = meanAndScale(yValues);
  if (!yNormalization.scale) return { available: false, reason: 'Regression is undefined for a constant outcome.' };
  const yMean = yNormalization.meanScaled;
  const centeredY = yValues.map(value => value / yNormalization.scale - yMean);
  let totalSumSquares = centeredY.reduce((sum, value) => sum + value * value, 0);
  if (!(totalSumSquares > 0) || !Number.isFinite(totalSumSquares)) return { available: false, reason: 'The outcome variation is outside the supported numeric range.' };

  const predictorNorms = [];
  const predictorMeans = [];
  for (let predictor = 0; predictor < selected.length; predictor += 1) {
    const values = complete.map(row => row.x[predictor]);
    const normalized = meanAndScale(values);
    if (!normalized.scale) return { available: false, reason: `Predictor ${selected[predictor]} is constant.` };
    const deviations = values.map(value => value / normalized.scale - normalized.meanScaled);
    const norm = deviations.reduce((current, value) => Math.hypot(current, value), 0);
    if (!(norm > 0) || !Number.isFinite(norm)) return { available: false, reason: `Predictor ${selected[predictor]} has no usable variation.` };
    predictorNorms.push({ rawScale: normalized.scale, centeredNorm: norm });
    predictorMeans.push(normalized.meanScaled);
  }
  const design = complete.map(row => row.x.map((value, predictor) => {
    const scale = predictorNorms[predictor].rawScale;
    return (value / scale - predictorMeans[predictor]) / predictorNorms[predictor].centeredNorm;
  }));
  const qr = householderLeastSquares(design, centeredY);
  if (!qr) return { available: false, reason: 'The predictors are linearly dependent or too close to dependent for stable estimation.' };

  const fittedCentered = design.map(row => row.reduce((sum, value, index) => sum + value * qr.coefficients[index], 0));
  const residualsScaled = centeredY.map((value, index) => value - fittedCentered[index]);
  const residualSumSquares = residualsScaled.reduce((sum, value) => sum + value * value, 0);
  const degreesOfFreedom = complete.length - parameterCount;
  if (!(residualSumSquares > 0) || !Number.isFinite(residualSumSquares)) return { available: false, reason: 'Residual variance is zero or outside the supported range; inferential estimates are undefined.' };
  const meanSquareErrorScaled = residualSumSquares / degreesOfFreedom;
  const rSquared = Math.max(0, Math.min(1, 1 - residualSumSquares / totalSumSquares));
  const adjustedRSquared = 1 - (1 - rSquared) * (complete.length - 1) / degreesOfFreedom;
  const fStatistic = ((totalSumSquares - residualSumSquares) / selected.length) / meanSquareErrorScaled;
  const fPValue = betaInc(1 / (1 + fStatistic * selected.length / degreesOfFreedom), degreesOfFreedom / 2, selected.length / 2);
  const critical = studentTQuantile(1 - (1 - confidenceLevel) / 2, degreesOfFreedom);
  const covarianceScaled = qr.covarianceBase.map(row => row.map(value => value * meanSquareErrorScaled));
  const slopeCoefficients = qr.coefficients.map((value, index) => yNormalization.scale * value / predictorNorms[index].rawScale / predictorNorms[index].centeredNorm);
  const slopeCovariance = covarianceScaled.map((row, i) => row.map((value, j) => {
    const left = yNormalization.scale / predictorNorms[i].rawScale / predictorNorms[i].centeredNorm;
    const right = yNormalization.scale / predictorNorms[j].rawScale / predictorNorms[j].centeredNorm;
    return value * left * right;
  }));
  const interceptTerms = predictorMeans.map((mean, index) => mean / predictorNorms[index].centeredNorm);
  const intercept = yNormalization.scale * yMean - slopeCoefficients.reduce((sum, value, index) => sum + value * (predictorMeans[index] * predictorNorms[index].rawScale), 0);
  const interceptVariance = (yNormalization.scale ** 2) * (meanSquareErrorScaled / complete.length
    + interceptTerms.reduce((sum, left, i) => sum + interceptTerms.reduce((inner, right, j) => inner + left * covarianceScaled[i][j] * right, 0), 0));
  const coefficientData = [
    { term: 'Intercept', estimate: intercept, standardError: Math.sqrt(Math.max(0, interceptVariance)) },
    ...selected.map((term, index) => ({ term, estimate: slopeCoefficients[index], standardError: Math.sqrt(Math.max(0, slopeCovariance[index][index])) })),
  ].map(item => {
    const statistic = item.estimate / item.standardError;
    const pValue = Math.max(0, Math.min(1, 2 * studentTCdf(-Math.abs(statistic), degreesOfFreedom)));
    const lower = item.estimate - critical * item.standardError;
    const upper = item.estimate + critical * item.standardError;
    return { ...item, statistic, degreesOfFreedom, pValue, confidenceInterval: { lower, upper, level: confidenceLevel } };
  });
  const rmse = yNormalization.scale * Math.sqrt(residualSumSquares / complete.length);
  const diagnostics = residualAssumptionDiagnostics(design, residualsScaled, meanSquareErrorScaled, complete.length, selected.length);
  const residualMinMseUnits = residualsScaled.reduce((value, residual) => Math.min(value, residual), Infinity) / Math.sqrt(meanSquareErrorScaled);
  const residualMaxMseUnits = residualsScaled.reduce((value, residual) => Math.max(value, residual), -Infinity) / Math.sqrt(meanSquareErrorScaled);
  const resultNumbers = [rSquared, adjustedRSquared, fStatistic, fPValue, critical, rmse, residualMinMseUnits, residualMaxMseUnits,
    ...coefficientData.flatMap(item => [item.estimate, item.standardError, item.statistic, item.pValue, item.confidenceInterval.lower, item.confidenceInterval.upper])];
  if (!resultNumbers.every(Number.isFinite) || !(fStatistic >= 0) || !(fPValue >= 0 && fPValue <= 1)) return { available: false, reason: 'Regression results exceed the supported numerical range.' };

  totalSumSquares *= yNormalization.scale ** 2;
  const residualSumSquaresRaw = residualSumSquares * yNormalization.scale ** 2;
  return {
    available: true,
    kind: 'ordinary-least-squares',
    outcome,
    predictors: selected,
    interceptIncluded: true,
    n: complete.length,
    skipped,
    degreesOfFreedom,
    minimumCellSize,
    confidenceLevel,
    rSquared,
    adjustedRSquared,
    rmse,
    fStatistic,
    fDegreesOfFreedom: { numerator: selected.length, denominator: degreesOfFreedom },
    fPValue,
    coefficients: coefficientData,
    residualSummary: { minResidualInMseUnits: residualMinMseUnits, maxResidualInMseUnits: residualMaxMseUnits },
    sumsOfSquares: { total: Number.isFinite(totalSumSquares) ? totalSumSquares : null, residual: Number.isFinite(residualSumSquaresRaw) ? residualSumSquaresRaw : null },
    diagnostics,
    assumptions: ['The conditional mean is linear in the included predictors and the model includes an intercept.', 'Observations should be independent; independence is not tested here.', 'D’Agostino–Pearson K² and classical Breusch–Pagan LM residual diagnostics are asymptotic screening tests, not proofs that assumptions hold; the classical Breusch–Pagan test also assumes normal errors. Results are not adjusted for multiple diagnostic testing.', 'Predictors must not be perfectly collinear; near-collinearity diagnostics are not included.', 'Complete-case analysis is used; missing values are not imputed.', 'Coefficient p-values are unadjusted across predictors; prespecify any multiplicity correction.'],
  };
}

export function exportResearchRegressionCsv(result) {
  const rows = [['Statistic', 'Value']];
  if (!result?.available || result.kind !== 'ordinary-least-squares') {
    rows.push(['Status', 'Unavailable or suppressed'], ['Reason', result?.reason || 'No result available.']);
  } else {
    rows.push(
      ['Model', 'Ordinary least squares with intercept; centered and scaled predictors; Householder QR'],
      ['Outcome', result.outcome], ['Predictors', result.predictors.join('; ')], ['Complete observations', result.n], ['Rows skipped', result.skipped],
      ['Residual degrees of freedom', result.degreesOfFreedom], ['R-squared', result.rSquared], ['Adjusted R-squared', result.adjustedRSquared],
      ['RMSE', result.rmse], ['Overall F statistic', result.fStatistic], ['Overall F numerator df', result.fDegreesOfFreedom.numerator],
      ['Overall F denominator df', result.fDegreesOfFreedom.denominator], ['Overall p-value', result.fPValue],
      ['Confidence level', result.confidenceLevel], ['Assumptions (not tested)', result.assumptions.join('; ')],
      ["D'Agostino-Pearson residual normality diagnostic", result.diagnostics.normality.available ? `${result.diagnostics.normality.statistic}; df=${result.diagnostics.normality.degreesOfFreedom}; p=${result.diagnostics.normality.pValue}` : `Not available: ${result.diagnostics.normality.reason}`],
      ['Breusch-Pagan residual variance diagnostic (classical; assumes normal errors)', result.diagnostics.heteroscedasticity.available ? `${result.diagnostics.heteroscedasticity.statistic}; df=${result.diagnostics.heteroscedasticity.degreesOfFreedom}; p=${result.diagnostics.heteroscedasticity.pValue}` : `Not available: ${result.diagnostics.heteroscedasticity.reason}`],
      ['Scope', 'Aggregate coefficient model; complete cases only; no source rows or fitted values exported. Aggregate output does not guarantee anonymity.'],
      ['', ''], ['Term', 'Estimate'], ['Term standard error', ''],
    );
    for (const item of result.coefficients) rows.push([item.term, item.estimate], [`${item.term} standard error`, item.standardError], [`${item.term} t`, item.statistic], [`${item.term} df`, item.degreesOfFreedom], [`${item.term} unadjusted p-value`, item.pValue], [`${item.term} CI lower`, item.confidenceInterval.lower], [`${item.term} CI upper`, item.confidenceInterval.upper]);
  }
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
