import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DATA_LAB_LIMITS,
  compareResearchNumericColumns,
  pairedResearchTTest,
  exportOneSampleTTestCsv,
  exportResearchDataSummaryCsv,
  getResearchDataChartRows,
  oneSampleTTest,
  parseResearchCsv,
  summarizeResearchData,
} from '../src/lib/research-data.mjs';

test('CSV parser handles BOM, CRLF, escaped quotes and line breaks inside quoted values', () => {
  const dataset = parseResearchCsv('\uFEFFname,score,note\r\n"Smith, Jo",1,"said ""yes"""\r\nAri,2,"line one\nline two"\r\n');
  assert.deepEqual(dataset.headers, ['name', 'score', 'note']);
  assert.deepEqual(dataset.rows, [
    ['Smith, Jo', '1', 'said "yes"'],
    ['Ari', '2', 'line one\nline two'],
  ]);
});

test('CSV parser rejects malformed rows, duplicate headers and unclosed quotes', () => {
  assert.throws(() => parseResearchCsv('a,b\n1'), /different number of columns/);
  assert.throws(() => parseResearchCsv('Name,name\nA,B'), /must be unique/);
  assert.throws(() => parseResearchCsv('a\n"unfinished'), /not closed/);
  assert.throws(() => parseResearchCsv('a\n"closed"tail'), /after a quoted/);
});

test('CSV parser enforces byte, row and column bounds', () => {
  assert.throws(() => parseResearchCsv('a\n1234', { ...DATA_LAB_LIMITS, bytes: 4 }), /5 MB limit/);
  assert.throws(() => parseResearchCsv('a\n1\n2', { ...DATA_LAB_LIMITS, rows: 1 }), /10,000 data-row limit/);
  assert.throws(() => parseResearchCsv('a,b\n1,2', { ...DATA_LAB_LIMITS, columns: 1 }), /50-column limit/);
});

test('summaries count blank cells and calculate reproducible sample statistics', () => {
  const dataset = parseResearchCsv('score,label\n1,alpha\n2,\n3,beta\n,alpha\n');
  const [score, label] = summarizeResearchData(dataset, { minimumCellSize: 1 });
  assert.equal(score.type, 'numeric');
  assert.equal(score.missing, 1);
  assert.equal(score.distinct, 3);
  assert.deepEqual(score.statistics, {
    count: 3,
    mean: 2,
    median: 2,
    modes: [],
    firstQuartile: 1.5,
    thirdQuartile: 2.5,
    interquartileRange: 1,
    min: 1,
    max: 3,
    range: 2,
    sampleVariance: 1,
    sampleStandardDeviation: 1,
    standardError: 1 / Math.sqrt(3),
    medianAbsoluteDeviation: 1,
    skewness: 0,
    excessKurtosis: null,
    meanConfidenceInterval: {
      available: true,
      level: 0.95,
      lower: -0.48413771175033027,
      upper: 4.48413771175033,
      standardError: 1 / Math.sqrt(3),
      degreesOfFreedom: 2,
      method: "Two-sided Student's t interval",
    },
  });
  assert.equal(label.type, 'text');
  assert.equal(label.missing, 1);
  assert.equal(label.distinct, 2);
  assert.equal(label.statistics, undefined);
});

test('mean confidence intervals match SciPy Student t reference values at selectable levels', () => {
  const { statistics } = summarizeResearchData(parseResearchCsv('value\n1\n2\n3'), { minimumCellSize: 1 })[0];
  // Reference values were computed with scipy.stats.t.ppf (SciPy 1.17.0).
  assert.ok(Math.abs(statistics.meanConfidenceInterval.lower - (-0.48413771175033027)) < 1e-12);
  assert.ok(Math.abs(statistics.meanConfidenceInterval.upper - 4.48413771175033) < 1e-12);

  const ninety = summarizeResearchData(parseResearchCsv('value\n1\n2\n3'), { minimumCellSize: 1, confidenceLevel: 0.90 })[0].statistics.meanConfidenceInterval;
  assert.ok(Math.abs(ninety.lower - 0.3141455391529515) < 1e-12);
  assert.ok(Math.abs(ninety.upper - 3.6858544608470485) < 1e-12);

  const ninetyNine = summarizeResearchData(parseResearchCsv('value\n1\n2\n3'), { minimumCellSize: 1, confidenceLevel: 0.99 })[0].statistics.meanConfidenceInterval;
  assert.ok(Math.abs(ninetyNine.lower - (-3.7301108937150005)) < 1e-12);
  assert.ok(Math.abs(ninetyNine.upper - 7.7301108937150005) < 1e-12);
});

test('mean confidence intervals fail closed for insufficient, constant, or unsupported inputs', () => {
  const singleton = summarizeResearchData(parseResearchCsv('value\n4'), { minimumCellSize: 1 })[0];
  assert.equal(singleton.statistics.meanConfidenceInterval.available, false);
  assert.match(singleton.statistics.meanConfidenceInterval.reason, /At least two/);

  const constant = summarizeResearchData(parseResearchCsv('value\n4\n4\n4'), { minimumCellSize: 1 })[0];
  assert.equal(constant.statistics.meanConfidenceInterval.available, false);
  assert.match(constant.statistics.meanConfidenceInterval.reason, /constant column/);

  assert.throws(() => summarizeResearchData(parseResearchCsv('value\n1\n2'), { minimumCellSize: 1, confidenceLevel: 0.92 }), /90%, 95%, or 99%/);

  const outsideRange = summarizeResearchData(parseResearchCsv('value\n1e308\n-1e308'), { minimumCellSize: 1 })[0];
  assert.equal(outsideRange.statistics.meanConfidenceInterval.available, false);
  assert.match(outsideRange.statistics.meanConfidenceInterval.reason, /representable numeric range/);
});

test('all-missing columns are identified without inventing a text or numeric type', () => {
  const [, summary] = summarizeResearchData(parseResearchCsv('value,empty\n1,\n2,'));
  assert.equal(summary.type, 'empty');
  assert.equal(summary.missing, 2);
});

test('chart rows are numeric, skip blanks and obey the requested cap', () => {
  const dataset = parseResearchCsv('value\n1\n\n2\n3');
  assert.deepEqual(getResearchDataChartRows(dataset, 'value', 2), [{ row: 1, value: 1 }, { row: 2, value: 2 }]);
  assert.deepEqual(getResearchDataChartRows(dataset, 'unknown'), []);
});

test('summary CSV quotes cells, protects formulas and retains negative numeric results', () => {
  const summary = summarizeResearchData(parseResearchCsv('metric,=danger,"A ""quote"""\n-4,2,x\n-2,3,y'), { minimumCellSize: 1 });
  const csv = exportResearchDataSummaryCsv(summary);
  assert.match(csv, /"'=danger"/);
  assert.match(csv, /"A ""quote"""/);
  assert.match(csv, /,"-4"/);
  assert.match(csv, /,"-2"/);
  const parsed = parseResearchCsv(csv);
  assert.equal(parsed.headers.includes('Mean CI lower'), true);
  assert.ok(parsed.rows.every(row => row.length === parsed.headers.length));
  assert.equal(csv.includes("Two-sided Student's t interval"), true);
});

test('CSV preserves explicitly empty observations while ignoring blank physical lines', () => {
  const dataset = parseResearchCsv('a,b\n1,2\n,\n"",""\n\n3,4\n');
  assert.deepEqual(dataset.rows, [['1','2'], ['',''], ['',''], ['3','4']]);
  const [a,b] = summarizeResearchData(dataset, { minimumCellSize: 1 });
  assert.equal(a.rows, 4);
  assert.equal(a.missing, 2);
  assert.equal(b.missing, 2);
  assert.deepEqual(parseResearchCsv('value\n1\n""\n\n2').rows, [['1'], [''], ['2']]);
  assert.throws(() => parseResearchCsv('a,b\n1,2\n,', { ...DATA_LAB_LIMITS, rows: 1 }), /data-row limit/);
});

test('quartiles use type 7 interpolation and respect disclosure threshold', () => {
  const data = parseResearchCsv('value\n1\n2\n3\n4');
  const [visible] = summarizeResearchData(data, { minimumCellSize: 1 });
  assert.equal(visible.statistics.firstQuartile, 1.75);
  assert.equal(visible.statistics.thirdQuartile, 3.25);
  const [hidden] = summarizeResearchData(data, { minimumCellSize: 5 });
  assert.equal(hidden.statistics, null);
  assert.match(exportResearchDataSummaryCsv([visible]), /"Q1 \(type 7\)"/);
  assert.match(exportResearchDataSummaryCsv([visible]), /"1.75","3.25"/);
});
test('quartiles remain finite across extreme opposite signs', () => {
  const [summary] = summarizeResearchData(parseResearchCsv('x\n-1e308\n1e308'), { minimumCellSize: 1 });
  assert.equal(summary.statistics.firstQuartile, -5e307);
  assert.equal(summary.statistics.thirdQuartile, 5e307);
});

test('expanded descriptive statistics match an independent SciPy reference and list tied modes', () => {
  const [summary] = summarizeResearchData(parseResearchCsv('value\n1\n2\n2\n4'), { minimumCellSize: 1 });
  const { statistics } = summary;
  // Reference values use SciPy 1.17.0: sample variance (ddof=1), SEM, and raw MAD.
  assert.deepEqual(statistics.modes, [2]);
  assert.equal(statistics.range, 3);
  assert.equal(statistics.interquartileRange, 0.75);
  assert.ok(Math.abs(statistics.sampleVariance - 19 / 12) < 1e-14);
  assert.ok(Math.abs(statistics.standardError - Math.sqrt(19 / 12) / 2) < 1e-14);
  assert.equal(statistics.medianAbsoluteDeviation, 0.5);
  assert.ok(Math.abs(statistics.skewness - 1.1293381149712478) < 1e-12);
  assert.ok(Math.abs(statistics.excessKurtosis - 2.2271468144044313) < 1e-12);

  const tied = summarizeResearchData(parseResearchCsv('value\n1\n1\n2\n2\n3'), { minimumCellSize: 1 })[0];
  assert.deepEqual(tied.statistics.modes, [1, 2]);
  const noMode = summarizeResearchData(parseResearchCsv('value\n1\n2\n3'), { minimumCellSize: 1 })[0];
  assert.deepEqual(noMode.statistics.modes, []);
  assert.equal(noMode.statistics.skewness, 0);
  assert.equal(noMode.statistics.excessKurtosis, null);
  const singleton = summarizeResearchData(parseResearchCsv('value\n1\n2'), { minimumCellSize: 1 })[0];
  assert.equal(singleton.statistics.skewness, null);
  assert.equal(singleton.statistics.excessKurtosis, null);
});

test('expanded descriptive statistics respect small-cell suppression and numeric overflow', () => {
  const [hidden] = summarizeResearchData(parseResearchCsv('value\n1\n2\n2\n4'), { minimumCellSize: 5 });
  assert.equal(hidden.statistics, null);
  assert.equal(hidden.statisticsSuppressed, true);

  const [extreme] = summarizeResearchData(parseResearchCsv('value\n-1e308\n1e308'), { minimumCellSize: 1 });
  assert.equal(extreme.statistics.range, null);
  assert.equal(extreme.statistics.sampleVariance, null);
  assert.equal(extreme.statistics.interquartileRange, 1e308);
  assert.equal(Number.isFinite(extreme.statistics.standardError), true);
});
test('one-sample Student t test matches SciPy references for zero and nonzero null means', () => {
  const data = parseResearchCsv('value\n1\n2\n3');
  const zero = oneSampleTTest(data, 'value', 0, { minimumCellSize: 1 });
  // scipy.stats.ttest_1samp([1, 2, 3], 0), SciPy 1.17.0.
  assert.equal(zero.available, true);
  assert.ok(Math.abs(zero.statistic - 3.464101615137755) < 1e-12);
  assert.ok(Math.abs(zero.pValue - 0.07417990022744854) < 1e-12);
  assert.equal(zero.degreesOfFreedom, 2);
  assert.equal(zero.cohensD, 2);
  assert.ok(Math.abs(zero.confidenceInterval.lower - (-0.48413771175033027)) < 1e-12);
  assert.ok(Math.abs(zero.confidenceInterval.upper - 4.48413771175033) < 1e-12);

  const centered = oneSampleTTest(data, 'value', 2, { minimumCellSize: 1 });
  assert.equal(centered.statistic, 0);
  assert.equal(centered.pValue, 1);
  assert.equal(centered.meanDifference, 0);

  const other = oneSampleTTest(parseResearchCsv('v\n2\n4\n6\n8\n10'), 'v', 4, { minimumCellSize: 1 });
  // scipy.stats.ttest_1samp([2, 4, 6, 8, 10], 4), SciPy 1.17.0.
  assert.ok(Math.abs(other.statistic - 1.414213562373095) < 1e-12);
  assert.ok(Math.abs(other.pValue - 0.2301996410804989) < 1e-12);
});

test('one-sample test excludes missing rows and masks all results below k without exposing n', () => {
  const data = parseResearchCsv('v\n1\n""\n2\n3');
  const result = oneSampleTTest(data, 'v', 0, { minimumCellSize: 1, confidenceLevel: 0.90 });
  assert.equal(result.available, true);
  assert.equal(result.count, 3);
  assert.equal(result.skipped, 1);
  assert.equal(result.confidenceInterval.level, 0.90);

  const hidden = oneSampleTTest(data, 'v', 0, { minimumCellSize: 4 });
  assert.equal(hidden.available, false);
  assert.equal(hidden.suppressed, true);
  assert.equal('count' in hidden, false);
  assert.doesNotMatch(exportOneSampleTTestCsv(hidden), /"count"/i);
});

test('one-sample test fails closed for too few, constant, invalid, and unrepresentable inputs', () => {
  const singleton = oneSampleTTest(parseResearchCsv('v\n4'), 'v', 0, { minimumCellSize: 1 });
  assert.equal(singleton.available, false);
  assert.match(singleton.reason, /At least two/);

  const constant = oneSampleTTest(parseResearchCsv('v\n4\n4\n4'), 'v', 0, { minimumCellSize: 1 });
  assert.equal(constant.available, false);
  assert.match(constant.reason, /constant sample/);

  assert.match(oneSampleTTest(parseResearchCsv('v\nx\ny'), 'v', 0).reason, /numeric values/);
  assert.match(oneSampleTTest(parseResearchCsv('v\n1\n2'), 'missing', 0).reason, /existing numeric column/);
  assert.match(oneSampleTTest(parseResearchCsv('v\n1\n2'), 'v', 'Infinity').reason, /finite numeric/);
  assert.match(oneSampleTTest(parseResearchCsv('v\n-1e308\n1e308'), 'v', 0, { minimumCellSize: 1 }).reason, /representable numeric range/);
});

test('one-sample result CSV is rectangular, aggregate-only, quoted, and formula-safe', () => {
  const data = parseResearchCsv('=metric\n1\n2\n3');
  const result = oneSampleTTest(data, '=metric', 0, { minimumCellSize: 1 });
  const csv = exportOneSampleTTestCsv(result);
  const parsed = parseResearchCsv(csv);
  assert.ok(parsed.rows.every(row => row.length === parsed.headers.length));
  assert.match(csv, /"'=metric"/);
  assert.match(csv, /"Cohen's d"/);
  assert.match(csv, /Aggregate-only output does not guarantee anonymity/);
  assert.equal(csv.includes('\r\n"1"\r\n'), false, 'source observations are not exported as rows');
  assert.equal(parsed.rows.find(row => row[0] === 'Two-sided p-value')[1], String(result.pValue));
});


test('numeric analyses do not convert out-of-range decimals to zero or silently omit them', () => {
  for (const invalid of ['1e-400', '-1e-400', '9e999']) {
    const data = parseResearchCsv('x,y\n1,2\n2,4\n3,6\n' + invalid + ',8');
    const summary = summarizeResearchData(data, { minimumCellSize: 1 })[0];
    assert.equal(summary.type, 'text');
    assert.equal(summary.statistics, undefined);
    assert.deepEqual(getResearchDataChartRows(data, 'x', 2), []);
    assert.equal(oneSampleTTest(data, 'x', 0, { minimumCellSize: 1 }).available, false);
    assert.equal(pairedResearchTTest(data, 'x', 'y', { minimumCellSize: 1 }).available, false);
    const correlation = compareResearchNumericColumns(data, 'x', 'y', { minimumCellSize: 1 });
    assert.equal(correlation.available, false);
    assert.match(correlation.reason, /representable numeric range/);
    const validData = parseResearchCsv('x\n1\n2\n3');
    assert.equal(oneSampleTTest(validData, 'x', invalid, { minimumCellSize: 1 }).available, false);
  }
  const zeros = parseResearchCsv('x\n0e-400\n-0.00\n+0E999');
  assert.equal(summarizeResearchData(zeros, { minimumCellSize: 1 })[0].type, 'numeric');
  assert.equal(getResearchDataChartRows(zeros, 'x').length, 3);
  assert.ok(getResearchDataChartRows(zeros, 'x').every(row => row.value === 0));
});


test('Data Lab study guide gives method boundaries without pretending to automate design', () => {
  const source = readFileSync(new URL('../src/pages/ResearchDataLab.jsx', import.meta.url), 'utf8');
  assert.match(source, /Study design &amp; statistical method guide/);
  for (const label of ['Two independent groups', 'Paired measurements', 'Three or more independent groups', 'Continuous outcome and predictors', 'Binary outcome', 'Planning a study']) {
    assert.ok(source.includes(label), label);
  }
  assert.match(source, /These are starting points, not automated recommendations/);
  assert.match(source, /Clustered, repeated-measures, censored and complex survey data/);
  assert.doesNotMatch(source, /automatically recommends the statistically significant method/i);
});
