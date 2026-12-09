import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResearchCsv } from '../src/lib/research-data.mjs';
import { exportResearchLogisticReport, researchLogisticRegression } from '../src/lib/research-data-logistic.mjs';

const close = (actual, expected, tolerance = 1e-8) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should be within ${tolerance} of ${expected}`);

function twoGroupTable() {
  const rows = ['group,event'];
  for (const [group, event, count] of [[0, 1, 20], [0, 0, 30], [1, 1, 30], [1, 0, 20]]) {
    for (let index = 0; index < count; index += 1) rows.push(`${group},${event}`);
  }
  return parseResearchCsv(rows.join('\n'));
}

test('binary logit matches the exact two-group maximum-likelihood solution', () => {
  const result = researchLogisticRegression(twoGroupTable(), 'event', ['group'], { minimumCellSize: 5, confidenceLevel: 0.95 });
  assert.equal(result.available, true);
  assert.equal(result.n, 100);
  assert.equal(result.events, 50);
  assert.equal(result.nonEvents, 50);
  assert.equal(result.converged, true);
  close(result.coefficients[0].estimate, Math.log(2 / 3));
  close(result.coefficients[1].estimate, Math.log(2.25));
  close(result.coefficients[0].standardError, Math.sqrt(1 / 12));
  close(result.coefficients[1].standardError, Math.sqrt(1 / 6));
  close(result.coefficients[1].oddsRatio, 2.25);
  close(result.coefficients[1].pValue, 0.046992782617714, 1e-10);
  close(result.nullLogLikelihood, 100 * Math.log(0.5));
  assert.ok(result.likelihoodRatio > 0);
  assert.ok(result.likelihoodRatioPValue > 0 && result.likelihoodRatioPValue < 1);
  assert.equal(result.diagnostics.linearityInLogit.available, false);
  assert.equal(result.diagnostics.independence.available, false);
  assert.equal(result.diagnostics.calibration.available, false);
});

test('logistic Wald p-values retain small tails and match independent normal references', () => {
  const rows = ['group,event'];
  for (const [group, event, count] of [[0, 0, 600], [0, 1, 400], [1, 0, 400], [1, 1, 600]]) {
    for (let index = 0; index < count; index += 1) rows.push(`${group},${event}`);
  }
  const result = researchLogisticRegression(parseResearchCsv(rows.join('\n')), 'event', ['group'], { minimumCellSize: 5 });
  assert.equal(result.available, true);
  const slope = result.coefficients[1];
  assert.ok(slope.zStatistic > 8.8);
  assert.ok(slope.pValue > 0, 'a representable tail probability must not be rounded to zero');
  const scipyReferencePValue = 6.490827948314533e-19;
  assert.ok(Math.abs(slope.pValue / scipyReferencePValue - 1) < 1e-8,
    `expected SciPy two-sided normal tail ${scipyReferencePValue}, received ${slope.pValue}`);
});

test('logistic complete cases, class disclosure and separation fail closed', () => {
  const parsed = parseResearchCsv('x,y\n0,0\n1,0\n1,1\n2,1\n3,\n4,2\n,1');
  const result = researchLogisticRegression(parsed, 'y', ['x'], { minimumCellSize: 1 });
  assert.equal(result.available, false);
  assert.equal(result.n, 4);
  assert.equal(result.skipped, 3);
  assert.equal(researchLogisticRegression(twoGroupTable(), 'event', ['group'], { minimumCellSize: 51 }).suppressed, true);

  const separated = parseResearchCsv(`x,y\n${Array.from({ length: 40 }, (_, i) => `${i < 20 ? 0 : 1},${i < 20 ? 0 : 1}`).join('\n')}`);
  const rejected = researchLogisticRegression(separated, 'y', ['x'], { minimumCellSize: 1 });
  assert.equal(rejected.available, false);
  assert.match(rejected.reason, /separation|converge|stable progress/i);
});

test('reproducible logistic JSON report includes model provenance, diagnostics and no source observations', () => {
  const result = researchLogisticRegression(twoGroupTable(), 'event', ['group'], { minimumCellSize: 5 });
  const report = JSON.parse(exportResearchLogisticReport(result, { datasetFingerprint: 'a'.repeat(64) }));
  assert.equal(report.schema, 'eylo-research-logistic-report/v1');
  assert.equal(report.input.datasetFingerprint, 'a'.repeat(64));
  assert.equal(report.input.eventCode, '1');
  assert.equal(report.input.completeCases, 100);
  close(report.coefficients[1].oddsRatio, 2.25);
  assert.match(JSON.stringify(report), /linearity of continuous predictors in the logit is not tested/i);
  assert.doesNotMatch(JSON.stringify(report), /"rows"|"observations"/i);
  assert.throws(() => exportResearchLogisticReport({ available: false }), /successful logistic regression/);
});
