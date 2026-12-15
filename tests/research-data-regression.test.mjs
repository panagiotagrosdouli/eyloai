import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseResearchCsv } from '../src/lib/research-data.mjs';
import { exportResearchRegressionCsv, researchLinearRegression } from '../src/lib/research-data-regression.mjs';

const close = (actual, expected, tolerance = 1e-10) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should be within ${tolerance} of ${expected}`);

test('simple OLS regression recovers a known intercept, slope and analytical fit statistics', () => {
  const dataset = parseResearchCsv('x,y\n-2,-2\n-1,4\n0,5\n1,6\n2,12');
  const result = researchLinearRegression(dataset, 'y', ['x'], { minimumCellSize: 1 });
  assert.equal(result.available, true);
  assert.equal(result.n, 5);
  assert.equal(result.degreesOfFreedom, 3);
  close(result.coefficients[0].estimate, 5);
  close(result.coefficients[1].estimate, 3);
  close(result.rSquared, 0.9);
  close(result.adjustedRSquared, 0.8666666666666667);
  close(result.fStatistic, 27);
  close(result.coefficients[1].standardError, Math.sqrt(1 / 3));
  close(result.coefficients[0].standardError, 0.8164965809277265);
  close(result.coefficients[1].pValue, 0.013846832988859059);
  close(result.fPValue, 0.013846832988859045);
  close(result.coefficients[1].confidenceInterval.lower, 1.1626137689629208);
  assert.ok(result.fPValue > 0 && result.fPValue < 0.05);
  assert.ok(result.coefficients.every(item => Number.isFinite(item.confidenceInterval.lower) && Number.isFinite(item.confidenceInterval.upper)));
});

test('multiple regression estimates conditional effects and complete-case coverage', () => {
  const dataset = parseResearchCsv('x1,x2,y\n-2,-1,2.5\n-1,1,-0.5\n0,-1,4.5\n1,1,5.5\n2,-1,9.5\n0,1,2.5\n1,,100');
  const result = researchLinearRegression(dataset, 'y', ['x1', 'x2'], { minimumCellSize: 1 });
  assert.equal(result.available, true);
  assert.equal(result.n, 6);
  assert.equal(result.skipped, 1);
  close(result.coefficients[0].estimate, 4);
  close(result.coefficients[1].estimate, 2);
  close(result.coefficients[2].estimate, -1.5);
  close(result.rSquared, 53.5 / 57.5);
  close(result.coefficients[0].standardError, 0.47140452079103173);
  close(result.coefficients[1].standardError, 0.3651483716701108);
  close(result.coefficients[1].pValue, 0.011966912298547423);
  close(result.coefficients[2].pValue, 0.050017884854293176);
  close(result.fStatistic, 20.0625);
  close(result.fPValue, 0.01834797839014365);
  assert.equal(result.fDegreesOfFreedom.numerator, 2);
  assert.match(result.assumptions.join(' '), /independence is not tested/i);
  assert.equal(result.diagnostics.residualShape.available, true);
  assert.equal(result.diagnostics.heteroscedasticity.available, false);
  assert.match(result.diagnostics.heteroscedasticity.reason, /at least 21/i);
});

test('residual shape is descriptive while the variance screen matches an independent reference', () => {
  const rows = Array.from({ length: 24 }, (_, index) => {
    const x = index;
    const error = (index % 3 - 1) * (1 + index / 12);
    return [String(x), String(3 + 2 * x + error)];
  });
  const result = researchLinearRegression({ headers: ['x', 'y'], rows }, 'y', ['x'], { minimumCellSize: 1 });
  assert.equal(result.available, true);
  assert.equal(result.diagnostics.heteroscedasticity.available, true);
  assert.equal(result.diagnostics.heteroscedasticity.method, 'Breusch–Pagan LM (classical)');
  close(result.diagnostics.heteroscedasticity.statistic, 6.949715432478077);
  close(result.diagnostics.heteroscedasticity.pValue, 0.0083832567315476);
  const firstHalf = Array.from({ length: 12 }, (_, index) => [-1, 0, 1][index % 3]);
  const errors = [...firstHalf, ...firstHalf.slice().reverse()];
  const orthogonalRows = errors.map((error, index) => [String(index), String(3 + 2 * index + error)]);
  const orthogonal = researchLinearRegression({ headers: ['x', 'y'], rows: orthogonalRows }, 'y', ['x'], { minimumCellSize: 1 });
  assert.equal(orthogonal.available, true);
  assert.equal(orthogonal.diagnostics.residualShape.available, true);
  assert.match(orthogonal.diagnostics.residualShape.method, /unadjusted and descriptive/i);
  close(orthogonal.diagnostics.residualShape.skewness, 0);
  close(orthogonal.diagnostics.residualShape.excessKurtosis, -1.5);
  assert.equal('pValue' in orthogonal.diagnostics.residualShape, false);
  assert.equal('statistic' in orthogonal.diagnostics.residualShape, false);
  assert.match(orthogonal.assumptions.join(' '), /conventional OLS standard errors.*assume constant error variance/i);
  assert.match(orthogonal.assumptions.join(' '), /finite-sample t\/F inference also assumes normally distributed errors/i);
  assert.match(orthogonal.assumptions.join(' '), /descriptive only, not a calibrated normality test/i);
  const exported = exportResearchRegressionCsv(result);
  assert.match(exported, /Residual shape descriptors.*descriptive only/i);
  assert.match(exported, /Breusch-Pagan residual variance diagnostic/);
  assert.match(exported, /assumes normal errors/);
});

test('regression fails closed for disclosure, insufficient df and dependent predictors', () => {
  const small = parseResearchCsv('x,y\n0,1\n1,2\n2,4\n3,5');
  assert.equal(researchLinearRegression(small, 'y', ['x']).suppressed, true);
  const tooSmallForInference = parseResearchCsv('x,y\n0,1\n1,2');
  assert.match(researchLinearRegression(tooSmallForInference, 'y', ['x'], { minimumCellSize: 1 }).reason, /at least 3 complete observations/i);
  const duplicate = parseResearchCsv('x1,x2,y\n0,0,1\n1,2,3\n2,4,4\n3,6,8\n4,8,7\n5,10,9');
  assert.match(researchLinearRegression(duplicate, 'y', ['x1', 'x2'], { minimumCellSize: 1 }).reason, /linearly dependent/i);
});

test('aggregate regression export contains coefficients and method disclosures but not raw observations', () => {
  const dataset = parseResearchCsv('x,y\n-2,-2\n-1,4\n0,5\n1,6\n2,12');
  const csv = exportResearchRegressionCsv(researchLinearRegression(dataset, 'y', ['x'], { minimumCellSize: 1 }));
  assert.match(csv, /Householder QR/);
  assert.match(csv, /unadjusted p-value/i);
  assert.match(csv, /Aggregate output does not guarantee anonymity/);
  assert.doesNotMatch(csv, /-2,-2/);
  assert.doesNotMatch(csv, /"-2"|"-1"|"12"/);
  const page = readFileSync(new URL('../src/pages/ResearchDataLab.jsx', import.meta.url), 'utf8');
  assert.match(page, /Residual assumption diagnostics/);
  assert.match(page, /Independence is not tested/);
  assert.match(page, /Unadjusted residual moment skewness and excess kurtosis are descriptive only/);
  assert.match(page, /Breusch–Pagan screen does not correct them/);
  assert.match(page, /Classical finite-sample t\/F inference also assumes normally distributed errors/);
});


test('variance inflation factors match inverse predictor correlation and are exported without a universal cutoff', () => {
  const rows = [
    [-1, -1, 2], [-1, 0, 0], [1, 0, 5], [1, 1, 6],
    [-2, -2, 1], [-2, 0, -2], [2, 0, 7], [2, 2, 9],
  ].map(row => row.map(String));
  const result = researchLinearRegression({ headers: ['x1', 'x2', 'y'], rows }, 'y', ['x1', 'x2'], { minimumCellSize: 1 });
  assert.equal(result.available, true);
  const vifs = result.diagnostics.multicollinearity.predictors;
  close(vifs[0].value, 2);
  close(vifs[1].value, 2);
  const csv = exportResearchRegressionCsv(result);
  assert.match(csv, /Variance inflation factors \(no universal cutoff applied\)/);
  assert.match(csv, /x1: 1\.999.*; x2: 1\.999/);
  const page = readFileSync(new URL('../src/pages/ResearchDataLab.jsx', import.meta.url), 'utf8');
  assert.match(page, /Predictor collinearity \(VIF\)/);
  assert.match(page, /has no universal cutoff/);
});
