import test from 'node:test';
import assert from 'node:assert/strict';
import { parseResearchCsv, researchOneWayAnova, researchWelchAnova, researchKruskalWallis, exportResearchAnovaCsv, exportResearchKruskalWallisCsv } from '../src/lib/research-data.mjs';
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

test('Kruskal–Wallis matches SciPy references with and without tied observations', () => {
  // References: scipy.stats.kruskal, SciPy 1.17.0; includes the documented untied example.
  const untied = parseResearchCsv('v,g\n1,A\n3,A\n5,A\n7,A\n9,A\n2,B\n4,B\n6,B\n8,B\n10,B\n3,C\n3,C\n6,C\n7,C\n12,C');
  const result = researchKruskalWallis(untied, 'v', 'g', { minimumCellSize: 1 });
  assert.equal(result.available, true);
  assert.equal(result.kind, 'kruskal-wallis');
  assert.ok(Math.abs(result.statistic - 0.30830324909747264) < 1e-12);
  assert.ok(Math.abs(result.pValue - 0.8571420473819727) < 1e-12);
  assert.equal(result.degreesOfFreedom, 2);

  const tied = parseResearchCsv('v,g\n1,A\n1,A\n1,A\n2,A\n2,A\n2,A\n2,B\n2,B\n3,B\n3,B\n3,B\n4,B\n4,C\n4,C\n4,C\n5,C\n5,C\n5,C');
  const tiedResult = researchKruskalWallis(tied, 'v', 'g', { minimumCellSize: 1 });
  assert.equal(tiedResult.available, true);
  assert.ok(Math.abs(tiedResult.statistic - 13.946601941747568) < 1e-11);
  assert.ok(Math.abs(tiedResult.pValue - 0.0009365562527551437) < 1e-13);
  assert.ok(tiedResult.tieCorrection > 0 && tiedResult.tieCorrection < 1);
  assert.match(exportResearchKruskalWallisCsv(tiedResult), /H statistic \(tie corrected\)/);
  assert.doesNotMatch(exportResearchKruskalWallisCsv(tiedResult), /source rows/i);
});

test('Kruskal–Wallis fails closed for suppressed, undersized, invalid, or all-tied groups', () => {
  const data = parseResearchCsv('v,g\n1,A\n2,A\n3,A\n4,A\n5,A\n6,B\n7,B\n8,B\n9,B\n10,B');
  const suppressed = researchKruskalWallis(data, 'v', 'g', { minimumCellSize: 6 });
  assert.equal(suppressed.suppressed, true);
  assert.equal('groups' in suppressed, false);
  assert.equal(researchKruskalWallis(data, 'v', 'g', { minimumCellSize: 1 }).available, true);
  assert.match(researchKruskalWallis(parseResearchCsv('v,g\n1,A\n2,A\n3,A\n4,A\n5,B\n6,B\n7,B\n8,B\n9,B'), 'v', 'g', { minimumCellSize: 1 }).reason, /five observations/);
  assert.equal(researchKruskalWallis(parseResearchCsv('v,g\n1,A\n1,A\n1,A\n1,A\n1,A\n1,B\n1,B\n1,B\n1,B\n1,B'), 'v', 'g', { minimumCellSize: 1 }).available, false);
  assert.equal(researchKruskalWallis(data, 'g', 'v').available, false);
  assert.equal(researchKruskalWallis(parseResearchCsv('v,g\nnope,A\n2,A\n3,A\n4,A\n5,A\n6,B\n7,B\n8,B\n9,B\n10,B'), 'v', 'g', { minimumCellSize: 1 }).available, false);
});
