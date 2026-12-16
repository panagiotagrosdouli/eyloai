import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/pages/ResearchDataLab.jsx', import.meta.url), 'utf8');

test('quality audit runs on loaded browser-local dataset only', () => {
  assert.match(source, /dataset \? auditResearchDataQuality\(dataset\) : null/);
  assert.match(source, /Missing-data and consistency audit/);
  assert.match(source, /quality\.columns\.map/);
  assert.match(source, /No missing values are imputed/);
});

test('quality JSON export omits the raw dataset and stays on device', () => {
  assert.match(source, /Export quality JSON/);
  assert.match(source, /audit: prepareQualityAuditExport\(quality, minimumCellSize\)/);
  assert.match(source, /eylo-local-data-quality-v2/);
  assert.match(source, /file_dimensions_and_column_names_unmasked: true/);
  assert.match(source, /file_name: filename/);
  assert.match(source, /no raw dataset rows/);
  assert.doesNotMatch(source, /fetch\(.*quality/);
});

test('mean interval control documents its assumptions and uses the selected level', () => {
  assert.match(source, /Mean interval level/);
  assert.match(source, /aria-label="Mean interval confidence level"/);
  assert.match(source, /summarizeResearchData\(dataset, \{ minimumCellSize, confidenceLevel \}\), \[dataset, minimumCellSize, confidenceLevel\]/);
  assert.match(source, /independent, representative sampling/);
  assert.match(source, /not a significance or causal claim/);
  assert.match(source, /meanConfidenceInterval/);
});

test('one-sample t test is local, disclosure-aware, and reports assumptions and practical significance', () => {
  assert.match(source, /oneSampleTTest\(dataset, selectedTestColumn, testNullMean, \{ minimumCellSize, confidenceLevel \}\)/);
  assert.match(source, /aria-label="One-sample test numeric column"/);
  assert.match(source, /aria-label="Null mean"/);
  assert.match(source, /Two-sided p-value/);
  assert.match(source, /Cohen’s d/);
  assert.match(source, /Assumptions are not tested/);
  assert.match(source, /does not establish causation/);
  assert.match(source, /exportOneSampleTTestCsv/);
  assert.match(source, /<0\.001/);
  assert.doesNotMatch(source, /fetch\(.*oneSample/);
});

test('independent test defaults to Welch and exposes a pooled Student option', () => {
  assert.match(source, /const \[method, setMethod\] = useState\('welch'\)/);
  assert.match(source, /aria-label="Independent test outcome"/);
  assert.match(source, /aria-label="Independent test group"/);
  assert.match(source, /aria-label="Independent test method"/);
  assert.match(source, /Welch is the default/);
  assert.match(source, /equal population variances are justified/);
  assert.match(source, /Cohen’s d \(pooled SD\)/);
  assert.match(source, /independentResearchTTest/);
  assert.match(source, /exportIndependentResearchTTestCsv/);
});

test('descriptive correlation UI reports tie-corrected Kendall tau-b without inference claims', () => {
  assert.match(source, /Kendall rank correlation, τ-b/);
  assert.match(source, /Kendall τ-b measures ordinal association with correction for ties/);
  assert.match(source, /all three correlations use all pairs/);
});

test('group comparison exposes classical, Welch and Kruskal–Wallis methods with method-specific output', () => {
  assert.match(source, /aria-label="Group comparison method"/);
  assert.match(source, /Classical \(equal variances\)/);
  assert.match(source, /Welch \(unequal variances\)/);
  assert.match(source, /Kruskal–Wallis \(rank-based\)/);
  assert.match(source, /researchWelchAnova/);
  assert.match(source, /researchKruskalWallis/);
  assert.match(source, /exportResearchKruskalWallisCsv/);
  assert.match(source, /Dunn pairwise comparisons \(Holm adjusted\)/);
  assert.match(source, /researchDunnPostHoc/);
  assert.match(source, /Holm-adjusted p/);
  assert.match(source, /H statistic \(tie corrected\)/);
  assert.match(source, /result\.kind === 'one-way-anova' \? <div/);
  assert.match(source, /Welch ANOVA results/);
  assert.match(source, /exportResearchAnovaCsv\(result\)/);
});

test('Mann–Whitney UI exposes bounded inference and aggregate export', () => {
  const source = readFileSync(new URL('../src/pages/ResearchDataLab.jsx', import.meta.url), 'utf8');
  assert.ok(source.includes('researchMannWhitney(dataset, a, b, { minimumCellSize })'));
  assert.ok(source.includes('exportResearchMannWhitneyCsv(result)'));
  assert.ok(source.includes('Descriptive only: ties or a total sample size above 20'));
  assert.ok(source.includes('<MannWhitneyTest dataset={dataset}'));
});
