import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResearchCsv, researchOneWayAnova, researchWelchAnova, exportResearchAnovaCsv } from '../src/lib/research-data.mjs';
test('one-way ANOVA matches analytical three-group reference', () => {
  const data = parseResearchCsv('v,g\n1,A\n2,A\n3,A\n4,B\n5,B\n6,B\n7,C\n8,C\n9,C\n,C');
  const r = researchOneWayAnova(data, 'v', 'g', { minimumCellSize: 1 });
  assert.equal(r.available, true);
  assert.equal(r.dfBetween, 2);
  assert.equal(r.dfWithin, 6);
  assert.equal(r.skipped, 1);
  assert.ok(Math.abs(r.statistic - 27) < 1e-10);
  assert.ok(Math.abs(r.pValue - 0.001) < 1e-12);
  assert.ok(Math.abs(r.ssBetween - 54) < 1e-10);
  assert.ok(Math.abs(r.ssWithin - 6) < 1e-10);
  assert.ok(Math.abs(r.etaSquared - 0.9) < 1e-12);
  assert.ok(Math.abs(r.omegaSquared - 52 / 61) < 1e-12);
  assert.match(exportResearchAnovaCsv(r), /Omega squared/);
});
test('ANOVA rejects constant, invalid and suppressed groups', () => {
  const data = parseResearchCsv('v,g\n1,A\n2,A\n3,B\n4,B');
  const hidden = researchOneWayAnova(data, 'v', 'g', { minimumCellSize: 3 });
  assert.equal(hidden.suppressed, true);
  assert.equal('groups' in hidden, false);
  assert.equal(researchOneWayAnova(data, 'v', 'v').available, false);
  assert.equal(researchOneWayAnova(parseResearchCsv('v,g\n1,A\n1,A\n2,B\n2,B'), 'v', 'g', { minimumCellSize: 1 }).available, false);
});

test('Welch one-way ANOVA matches SciPy 1.17 unequal-variance reference', () => {
  // Reference: scipy.stats.f_oneway(*groups, equal_var=False), SciPy 1.17.0.
  const data = parseResearchCsv('v,g\n10,A\n11,A\n12,A\n9,A\n12,B\n13,B\n16,B\n10,B\n14,B\n20,C\n18,C\n24,C\n16,C\n22,C\n17,C');
  const r = researchWelchAnova(data, 'v', 'g', { minimumCellSize: 1 });
  assert.equal(r.available, true);
  assert.equal(r.kind, 'welch-one-way-anova');
  assert.equal(r.dfBetween, 2);
  assert.ok(Math.abs(r.statistic - 18.806758205863037) < 1e-12);
  assert.ok(Math.abs(r.dfWithin - 7.884894483922639) < 1e-12);
  assert.ok(Math.abs(r.pValue - 0.0009977180034121099) < 1e-13);
  assert.equal('ssBetween' in r, false);
  assert.match(exportResearchAnovaCsv(r), /Welch one-way ANOVA/);
  assert.doesNotMatch(exportResearchAnovaCsv(r), /Eta squared|Between SS/);
});

test('Welch ANOVA applies cell suppression and rejects zero within-group variance', () => {
  const small = parseResearchCsv('v,g\n1,A\n2,A\n3,B\n4,B');
  assert.equal(researchWelchAnova(small, 'v', 'g', { minimumCellSize: 3 }).suppressed, true);
  const constantGroup = parseResearchCsv('v,g\n1,A\n1,A\n3,B\n4,B');
  assert.equal(researchWelchAnova(constantGroup, 'v', 'g', { minimumCellSize: 1 }).available, false);
});
