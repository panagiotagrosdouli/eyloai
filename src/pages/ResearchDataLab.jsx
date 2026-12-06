Warning: truncated output (original token count: 23851)
Total output lines: 1169

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { BarChart3, Database, Download, FileSpreadsheet, LockKeyhole, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import {
  DATA_LAB_LIMITS,
  DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE,
  DATA_LAB_DISCLOSURE_THRESHOLDS,
  DATA_LAB_CONFIDENCE_LEVELS,
  compareResearchNumericColumns,
  exportResearchDataComparisonCsv,
  exportResearchDataSummaryCsv,
  exportOneSampleTTestCsv,
  getResearchDataChartRows,
  oneSampleTTest,
  pairedResearchTTest,
  independentResearchTTest,
  researchOneWayAnova,
  researchWelchAnova,
  researchMannWhitney,
  exportResearchMannWhitneyCsv,
  researchKruskalWallis,
  researchDunnPostHoc,
  exportResearchAnovaCsv,
  exportResearchKruskalWallisCsv,
  exportIndependentResearchTTestCsv,
  exportPairedResearchTTestCsv,
  parseResearchCsv,
  summarizeResearchData,
  summarizeResearchNumericByCategory,
} from '@/lib/research-data.mjs';
import { researchWilcoxon, exportResearchWilcoxonCsv } from '@/lib/research-data-wilcoxon.mjs';
import { auditResearchDataQuality } from '@/lib/research-data-quality.mjs';
import { sha256ResearchFile, buildResearchDataProvenance } from '@/lib/research-data-provenance.mjs';
import { exportResearchCatalogJson, getResearchCatalogEntriesForOwner, normalizeResearchCatalogEntry } from '@/lib/research-catalog.mjs';
import { researchLinearRegression, exportResearchRegressionCsv } from '@/lib/research-data-regression.mjs';

import { buildResearchFigureSvg, researchFigureScale } from '@/lib/research-figure.mjs';

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });

function downloadCsv(content, filename) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function displayNumber(value) {
  return value == null ? '—' : numberFormat.format(value);
}

function LinearRegression({ dataset, numericColumns, minimumCellSize, confidenceLevel }) {
  const [outcomeState, setOutcome] = useState(numericColumns[0] || '');
  const [predictorState, setPredictors] = useState(() => numericColumns.slice(1));
  const outcome = numericColumns.includes(outcomeState) ? outcomeState : numericColumns[0] || '';
  const availablePredictors = numericColumns.filter(column => column !== outcome);
  const predictors = predictorState.filter(column => availablePredictors.includes(column));
  const result = useMemo(() => researchLinearRegression(dataset, outcome, predictors, { minimumCellSize, confidenceLevel }), [dataset, outcome, predictors.join('\u0000'), minimumCellSize, confidenceLevel]);

  function chooseOutcome(nextOutcome) {
    setOutcome(nextOutcome);
    setPredictors(current => {
      const retained = current.filter(column => column !== nextOutcome && numericColumns.includes(column));
      if (retained.length) return retained;
      return numericColumns.filter(column => column !== nextOutcome).slice(0, 1);
    });
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="regression-title">
      <h2 id="regression-title" className="text-lg font-semibold">Linear regression</h2>
      <p className="mt-1 max-w-4xl text-sm text-muted-foreground">Ordinary least squares with an intercept; choose one outcome and one or more predictors for simple or multiple regression. The model uses complete cases and reports unadjusted coefficient p-values.</p>
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(12rem,1fr)_2fr]">
        <label className="grid content-start gap-1 text-xs font-medium text-muted-foreground">Outcome
          <select aria-label="Regression outcome" value={outcome} onChange={event => chooseOutcome(event.target.value)} disabled={!numericColumns.length} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
            {numericColumns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <fieldset className="grid gap-2">
          <legend className="text-xs font-medium text-muted-foreground">Predictors</legend>
          <div className="flex flex-wrap gap-2">
            {availablePredictors.map(column => <label key={column} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm">
              <input type="checkbox" checked={predictors.includes(column)} onChange={event => setPredictors(current => event.target.checked ? [...new Set([...current, column])] : current.filter(item => item !== column))} />
              {column}
            </label>)}
            {!availablePredictors.length && <p className="text-sm text-muted-foreground">At least two numeric columns are needed.</p>}
          </div>
        </fieldset>
      </div>
      {result.available ? <div className="mt-4 space-y-3" role="status" aria-live="polite">
        <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Complete observations', result.n], ['Rows skipped', result.skipped], ['R² / adjusted R²', `${displayNumber(result.rSquared)} / ${displayNumber(result.adjustedRSquared)}`],
            ['RMSE', displayNumber(result.rmse)], ['Overall F (df)', `${displayNumber(result.fStatistic)} (${result.fDegreesOfFreedom.numerator}, ${result.fDegreesOfFreedom.denominator})`],
            ['Overall p-value', result.fPValue < 0.001 ? '<0.001' : displayNumber(result.fPValue)],
          ].map(([label, value]) => <div key={label} className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd></div>)}
        </dl>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[42rem] text-left text-sm"><caption className="sr-only">Regression coefficient estimates and confidence intervals</caption>
            <thead className="bg-secondary/60"><tr>{['Term', 'Estimate', 'SE', 't', 'Unadjusted p', `${Math.round(confidenceLevel * 100)}% CI`].map(label => <th key={label} scope="col" className="p-3 font-semibold">{label}</th>)}</tr></thead>
            <tbody>{result.coefficients.map(item => <tr key={item.term} className="border-t border-border"><th scope="row" className="p-3 font-medium">{item.term}</th><td className="p-3 tabular-nums">{displayNumber(item.estimate)}</td><td className="p-3 tabular-nums">{displayNumber(item.standardError)}</td><td className="p-3 tabular-nums">{displayNumber(item.statistic)}</td><td className="p-3 tabular-nums">{item.pValue < 0.001 ? '<0.001' : displayNumber(item.pValue)}</td><td className="p-3 tabular-nums">{displayNumber(item.confidenceInterval.lower)} to {displayNumber(item.confidenceInterval.upper)}</td></tr>)}</tbody>
          </table>
        </div>
        <section className="rounded-lg border border-border p-4" aria-labelledby="regression-diagnostics-title">
          <h3 id="regression-diagnostics-title" className="font-semibold">Residual assumption diagnostics</h3>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {[
              { label: "D’Agostino–Pearson normality", diagnostic: result.diagnostics.normality },
              { label: 'Breusch–Pagan variance (classical)', diagnostic: result.diagnostics.heteroscedasticity },
            ].map(({ label, diagnostic }) => <div key={label} className="rounded-lg bg-secondary/40 p-3">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-sm font-medium">{diagnostic.available ? `${displayNumber(diagnostic.statistic)} (df ${diagnostic.degreesOfFreedom}); p=${diagnostic.pValue < 0.001 ? '<0.001' : displayNumber(diagnostic.pValue)}` : diagnostic.reason}</dd>
            </div>)}
          </dl>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">Asymptotic diagnostic p-values are screening evidence, not proof that assumptions hold. The classical Breusch–Pagan test assumes normal errors. Interpret both results with residual plots, study design, sample size and subject knowledge. Independence is not tested, and p-values are not adjusted across diagnostics.</p>
        </section>
        <button type="button" onClick={() => downloadCsv(exportResearchRegressionCsv(result), 'research-linear-regression.csv')} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary"><Download size={15} aria-hidden="true" /> Export regression CSV</button>
        <div className="space-y-1 text-xs leading-5 text-muted-foreground"><p>{result.assumptions.join(' ')}</p><p>Regression estimates associations conditional on the included predictors; they do not establish causation. Aggregate-only output is not guaranteed to be anonymous.</p></div>
      </div> : <p role="status" className="mt-4 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">{result.reason}</p>}
    </section>
  );
}


function PairedTest({ dataset, numericColumns, minimumCellSize, confidenceLevel }) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const a = numericColumns.includes(first) ? first : numericColumns[0] || '';
  const b = numericColumns.includes(second) && second !== a ? second : numericColumns.find(column => column !== a) || '';
  const result = useMemo(() => pairedResearchTTest(dataset, a, b, { minimumCellSize, confidenceLevel }), [dataset, a, b, minimumCellSize, confidenceLevel]);
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="paired-test-title">
      <h2 id="paired-test-title" className="text-lg font-semibold">Paired-samples mean test</h2>
      <p className="mt-1 text-sm text-muted-foreground">Compare matched measurements in the same row, using first minus second. Do not use this test for independent groups.</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">First measurement
          <select aria-label="Paired test first variable" value={a} onChange={event => setFirst(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
            {numericColumns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Second measurement
          <select aria-label="Paired test second variable" value={b} onChange={event => setSecond(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
            {numericColumns.filter(column => column !== a).map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <button type="button" disabled={!result.available} onClick={() => downloadCsv(exportPairedResearchTTestCsv(result), 'research-paired-t-test.csv')} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50">
          <Download size={15} aria-hidden="true" /> Export paired test CSV
        </button>
      </div>
      {result.available ? (
        <div className="mt-4 space-y-3" role="status" aria-live="polite">
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[
              ['Complete pairs', result.count], ['Rows skipped', result.skipped], ['Mean difference', displayNumber(result.meanDifference)],
              ['t statistic (df)', displayNumber(result.statistic) + ' (' + result.degreesOfFreedom + ')'],
              ['Two-sided p-value', result.pValue < 0.001 ? '<0.001' : displayNumber(result.pValue)],
              ['Cohen’s dz', displayNumber(result.cohensD)],
              [Math.round(confidenceLevel * 100) + '% CI', displayNumber(result.confidenceInterval.lower) + ' to ' + displayNumber(result.confidenceInterval.upper)],
            ].map(([label, value]) => <div key={label} className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd></div>)}
          </dl>
          <p className="text-xs text-muted-foreground">H₀: mean paired difference = 0. H₁: mean paired difference ≠ 0. Assumptions are not tested: {result.assumptions.join(' ')} Statistical significance does not establish practical importance or causation. Aggregate exports do not guarantee anonymity.</p>
        </div>
      ) : <p role="status" className="mt-4 text-sm text-muted-foreground">{result.reason}</p>}
    </section>
  );
}


function WilcoxonTest({ dataset, numericColumns, minimumCellSize }) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const a = numericColumns.includes(first) ? first : numericColumns[0] || '';
  const b = numericColumns.includes(second) && second !== a ? second : numericColumns.find(column => column !== a) || '';
  const result = useMemo(() => researchWilcoxon(dataset, a, b, { minimumCellSize }), [dataset, a, b, minimumCellSize]);
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="wilcoxon-title">
      <h2 id="wilcoxon-title" className="text-lg font-semibold">Wilcoxon signed-rank test</h2>
      <p className="mt-1 text-sm text-muted-foreground">Compare matched measurements within each row (first minus second). Zero differences are excluded. Exact inference is limited to 20 complete pairs without zeros or tied absolute differences.</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">First measurement
          <select aria-label="Wilcoxon first variable" value={a} onChange={event => setFirst(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
            {numericColumns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Second measurement
          <select aria-label="Wilcoxon second variable" value={b} onChange={event => setSecond(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
            {numericColumns.filter(column => column !== a).map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <button type="button" disabled={!result.available} onClick={() => downloadCsv(exportResearchWilcoxonCsv(result), 'research-wilcoxon.csv')} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50">
          <Download size={15} aria-hidden="true" /> Export Wilcoxon CSV
        </button>
      </div>
      {result.available ? (
        <div className="mt-4 space-y-3" role="status" aria-live="polite">
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Complete pairs', result.completePairs], ['Nonzero pairs', result.nonzeroPairs],
              ['Zero differences', result.zeroCount], ['Excluded rows', result.skipped],
              ['Signed-rank statistic (smaller rank sum)', displayNumber(result.statistic)],
              ['Positive rank sum', displayNumber(result.positiveRankSum)], ['Negative rank sum', displayNumber(result.negativeRankSum)],
              ['Signed rank-biserial (first minus second)', displayNumber(result.rankBiserial)],
              ['Exact two-sided p-value', result.pValue === null ? 'Not calculated' : result.pValue < 0.001 ? '<0.001' : displayNumber(result.pValue)],
            ].map(([label, value]) => <div key={label} className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd></div>)}
          </dl>
          {result.pValue === null && <p className="text-sm text-muted-foreground">Descriptive only: zeros, tied absolute differences or more than 20 pairs prevent exact inference in this implementation.</p>}
          <p className="text-xs text-muted-foreground">Assumptions are not tested: {result.assumptions.join(' ')} Floating-point subtraction can affect ties; check the precision of measurements before interpreting results. Statistical significance does not establish causation. Aggregate exports do not guarantee anonymity.</p>
        </div>
      ) : <p role="status" className="mt-4 text-sm text-muted-foreground">{result.reason}</p>}
    </section>
  );
}

function IndependentTest({ dataset, numericColumns, minimumCellSize, confidenceLevel }) {
  const [outcome, setOutcome] = useState('');
  const [group, setGroup] = useState('');
  const [method, setMethod] = useState('welch');
  const a = numericColumns.includes(outcome) ? outcome : numericColumns[0] || '';
  const groups = (dataset?.headers || []).filter(column => column !== a);
  const b = groups.includes(group) ? group : groups[0] || '';
  const result = useMemo(() => independentResearchTTest(dataset, a, b, { minimumCellSize, confidenceLevel, method }), [dataset, a, b, minimumCellSize, confidenceLevel, method]);
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="independent-test-title">
      <h2 id="independent-test-title" className="text-lg font-semibold">Independent-samples mean test</h2>
      <p className="mt-1 text-sm text-muted-foreground">Compare exactly two independent groups. Welch is the default; choose pooled Student only when equal population variances are justified.</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Numeric outcome
          <select aria-label="Independent test outcome" value={a} onChange={event => setOutcome(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
            {numericColumns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Grouping variable
          <select aria-label="Independent test group" value={b} onChange={event => setGroup(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
            {groups.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Method
          <select aria-label="Independent test method" value={method} onChange={event => setMethod(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
            <option value="welch">Welch (unequal variances)</option><option value="student">Student (equal variances)</option>
          </select>
        </label>
        <button type="button" disabled={!result.available} onClick={() => downloadCsv(exportIndependentResearchTTestCsv(result), 'research-independent-t-test.csv')} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50"><Download size={15} aria-hidden="true" /> Export independent test CSV</button>
      </div>
      {result.available ? (
        <div className="mt-4 space-y-3" role="status" aria-live="polite">
          <p className="text-sm break-words">First group: {result.firstLabel} (n={result.n}); second group: {result.secondLabel} (n={result.m}). Difference is first minus second. Excluded rows: {result.skipped}.</p>
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[
              ['First mean', displayNumber(result.firstMean)], ['Second mean', displayNumber(result.secondMean)], ['Mean difference', displayNumber(result.difference)],
              ['t statistic (df)', displayNumber(result.statistic) + ' (' + displayNumber(result.df) + ')'],
              ['Two-sided p-value', result.pValue < 0.001 ? '<0.001' : displayNumber(result.pValue)], ['Cohen’s d (pooled SD)', displayNumber(result.cohensD)],
              [Math.round(confidenceLevel * 100) + '% CI', displayNumber(result.confidenceInterval.lower) + ' to ' + displayNumber(result.confidenceInterval.upper)],
            ].map(([label, value]) => <div key={label} className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd></div>)}
          </dl>
          <p className="text-xs text-muted-foreground">H₀: group population means are equal. H₁: they differ. Assumptions are not tested: {result.assumptions.join(' ')} Statistical significance does not establish practical importance or causation. Aggregate exports do not guarantee anonymity.</p>
        </div>
      ) : <p role="status" className="mt-4 text-sm text-muted-foreground">{result.reason}</p>}
    </section>
  );
}


function MannWhitneyTest({ dataset, numericColumns, minimumCellSize }) {
  const [outcome, setOutcome] = useState('');
  const [group, setGroup] = useState('');
  const a = numericColumns.includes(outcome) ? outcome : numericColumns[0] || '';
  const groups = (dataset?.headers || []).filter(column => column !== a);
  const b = groups.includes(group) ? group : groups[0] || '';
  const result = useMemo(() => researchMannWhitney(dataset, a, b, { minimumCellSize }), [dataset, a, b, minimumCellSize]);
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="mann-whitney-title">
      <h2 id="mann-whitney-title" className="text-lg font-semibold">Mann–Whitney U test</h2>
      <p className="mt-1 text-sm text-muted-foreground">Compare ranks in two independent groups. Exact two-sided inference is limited to 20 total observations without ties; otherwise results are descriptive.</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Numeric outcome
          <select aria-label="Mann–Whitney outcome" value={a} onChange={event => setOutcome(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
            {numericColumns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Grouping variable
          <select aria-label="Mann–Whitney group" value={b} onChange={event => setGroup(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
            {groups.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <button type="button" disabled={!result.available} onClick={() => downloadCsv(exportResearchMannWhitneyCsv(result), 'research-mann-whitney.csv')} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50"><Download size={15} aria-hidden="true" /> Export Mann–Whitney CSV</button>
      </div>
      {result.available ? (
        <div className="mt-4 space-y-3" role="status" aria-live="polite">
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['First group U', displayNumber(result.statistic)], ['Second group U', displayNumber(result.secondU)],
              ['Rank-biserial (first minus second)', displayNumber(result.rankBiserial)],
              ['Exact two-sided p-value', result.pValue === null ? 'Not calculated' : result.pValue < 0.001 ? '<0.001' : displayNumber(result.pValue)],
            ].map(([label, value]) => <div key={label} className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd></div>)}
          </dl>
          <p className="break-words text-sm">{result.firstLabel}: n={result.n}; {result.secondLabel}: n={result.m}. Excluded rows: {result.skipped}.</p>
          {result.pValue === null && <p className="text-sm text-muted-foreground">Descriptive only: ties or a total sample size above 20 prevent exact inference in this implementation.</p>}
          <p className="text-xs text-muted-foreground">Assumptions are not tested: {result.assumptions.join(' ')} The null concerns equal distributions, not necessarily equal medians. Statistical significance does not establish causation. Aggregate exports do not guarantee anonymity.</p>
        </div>
      ) : <p role="status" className="mt-4 text-sm text-muted-foreground">{result.reason}</p>}
    </section>
  );
}

function AnovaTest({ dataset, numericColumns, minimumCellSize }) {
  const [outcome, setOutcome] = useState('');
  const [group, setGroup] = useState('');
  const [method, setMethod] = useState('classical');
  const a = numericColumns.includes(outcome) ? outcome : numericColumns[0] || '';
  const groups = (dataset?.headers || []).filter(column => column !== a);
  const b = groups.includes(group) ? group : groups[0] || '';
  const result = useMemo(() => method === 'welch'
    ? researchWelchAnova(dataset, a, b, { minimumCellSize })
    : method === 'kruskal'
      ? researchKruskalWallis(dataset, a, b, { minimumCellSize })
      : researchOneWayAnova(dataset, a, b, { minimumCellSize }), [dataset, a, b, minimumCellSize, method]);
  const kruskal = result.kind === 'kruskal-wallis';
  const postHoc = useMemo(() => kruskal && result.available
    ? researchDunnPostHoc(dataset, a, b, { minimumCellSize })
    : { available: false, reason: 'Dunn follow-up is available only for Kruskal–Wallis.' }, [dataset, a, b, minimumCellSize, kruskal, result.available]);
  const csvResult = kruskal ? { ...result, postHoc } : result;
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="anova-title">
      <h2 id="anova-title" className="text-lg font-semibold">Compare groups</h2>
      <p className="mt-1 text-sm text-muted-foreground">Compare independent groups with a one-way ANOVA or a rank-based Kruskal–Wallis omnibus test.</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Numeric outcome
          <select aria-label="Group comparison outcome" value={a} onChange={event => setOutcome(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
            {numericColumns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Grouping variable
          <select aria-label="Group comparison group" value={b} onChange={event => setGroup(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
            {groups.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Method
          <select aria-label="Group comparison method" value={method} onChange={event => setMethod(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
            <option value="classical">Classical (equal variances)</option>
            <option value="welch">Welch (unequal variances)</option>
            <option value="kruskal">Kruskal–Wallis (rank-based)</option>
          </select>
        </label>
        <button type="button" disabled={!result.available} onClick={() => downloadCsv(kruskal ? exportResearchKruskalWallisCsv(csvResult) : exportResearchAnovaCsv(result), kruskal ? 'research-kruskal-wallis.csv' : 'research-anova.csv')} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50"><Download size={15} aria-hidden="true" /> Export results CSV</button>
      </div>
      {result.available ? (
        <div className="mt-4 space-y-3" role="status" aria-live="polite">
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              [kruskal ? 'H statistic (tie corrected)' : 'F statistic', displayNumber(result.statistic)], ['p-value', result.pValue < 0.001 ? '<0.001' : displayNumber(result.pValue)],
              ...(kruskal ? [['Degrees of freedom', displayNumber(result.degreesOfFreedom)], ['Tie correction', displayNumber(result.tieCorrection)]] : result.kind === 'one-way-anova' ? [['Eta squared (η²)', displayNumber(result.etaSquared)], ['Omega squared (ω²)', displayNumber(result.omegaSquared)]] : [['Numerator df', displayNumber(result.dfBetween)], ['Denominator df', displayNumber(result.dfWithin)]]),
            ].map(([label, value]) => <div key={label} className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd></div>)}
          </dl>
          {kruskal ? <><div className="overflow-x-auto rounded-lg border border-border"><table className="w-full text-left text-sm"><caption className="p-3 text-left font-semibold">Group medians</caption><thead><tr>{['Group', 'n', 'Median'].map(label => <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead><tbody>{result.groups.map(item => <tr key={item.label} className="border-t border-border"><th scope="row" className="p-3">{item.label}</th><td className="p-3 tabular-nums">{item.count}</td><td className="p-3 tabular-nums">{displayNumber(item.median)}</td></tr>)}</tbody></table></div>
            {postHoc.available ? <div className="overflow-x-auto rounded-lg border border-border"><table className="w-full text-left text-sm"><caption className="p-3 text-left font-semibold">Dunn pairwise comparisons (Holm adjusted)</caption><thead><tr>{['Groups', 'Mean rank difference', 'z', 'Raw p', 'Holm-adjusted p'].map(label => <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead><tbody>{postHoc.comparisons.map(item => <tr key={`${item.firstLabel}:${item.secondLabel}`} className="border-t border-border"><th scope="row" className="p-3">{item.firstLabel} vs {item.secondLabel}</th><td className="p-3 tabular-nums">{displayNumber(item.meanRankDifference)}</td><td className="p-3 tabular-nums">{displayNumber(item.z)}</td><td className="p-3 tabular-nums">{displayNumber(item.pValue)}</td><td className="p-3 tabular-nums">{displayNumber(item.adjustedPValue)}{item.significant ? ' *' : ''}</td></tr>)}</tbody></table><p className="p-3 text-xs text-muted-foreground">Two-sided pooled-rank z approximations; Holm controls family-wise error across all pairs. * Adjusted p &lt; α={postHoc.alpha}.</p></div> : result.pValue < 0.05 ? <p role="status" className="text-sm text-muted-foreground">{postHoc.reason}</p> : null}
          </> : result.kind === 'one-way-anova' ? <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm"><caption className="p-3 text-left font-semibold">ANOVA table</caption>
              <thead><tr>{['Source', 'SS', 'df', 'MS', 'F'].map(label => <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead>
              <tbody>{[
                ['Between groups', result.ssBetween, result.dfBetween, result.msBetween, result.statistic],
                ['Within groups', result.ssWithin, result.dfWithin, result.msWithin, null],
                ['Total', result.ssTotal, result.n - 1, null, null],
              ].map(([label, ...values]) => <tr key={label} className="border-t border-border"><th scope="row" className="p-3">{label}</th>{values.map((value, index) => <td key={index} className="p-3 tabular-nums">{displayNumber(value)}</td>)}</tr>)}</tbody>
            </table>
          </div> : <div className="overflow-x-auto rounded-lg border border-border"><table className="w-full text-left text-sm"><caption className="p-3 text-left font-semibold">Welch ANOVA results</caption><thead><tr><th scope="col" className="p-3">Statistic</th><th scope="col" className="p-3">Value</th></tr></thead><tbody>{[['F', result.statistic], ['Numerator degrees of freedom', result.dfBetween], ['Denominator degrees of freedom', result.dfWithin], ['p-value', result.pValue]].map(([label, value]) => <tr key={label} className="border-t border-border"><th scope="row" className="p-3">{label}</th><td className="p-3 tabular-nums">{displayNumber(value)}</td></tr>)}</tbody></table></div>}
          <p className="text-xs text-muted-foreground">Complete observations: {result.n}. Excluded rows: {result.skipped}. Groups: {result.groups.length}. {kruskal ? <>H₀: group distributions are equal. A median/location interpretation also requires similarly shaped distributions. {postHoc.available ? 'Dunn follow-up compares pooled mean ranks; its normal-tail p-values are approximate.' : 'The omnibus result alone does not identify which groups differ.'} </> : <>H₀: all population means are equal. H₁: at least one differs. </>}Assumptions are not tested: {result.assumptions.join(' ')} {result.kind === 'one-way-anova' && <>Negative omega-squared estimates are retained. Unrepresentable sums of squares appear as dashes. </>}Aggregate exports do not guarantee anonymity.</p>
        </div>
      ) : <p role="status" className="mt-4 text-sm text-muted-foreground">{result.reason}</p>}
    </section>
  );
}

export default function ResearchDataLab() {
  const { user } = useAuth();
  const inputRef = useRef(null);
  const loadGenerationRef = useRef(0);
  useEffect(() => () => { loadGenerationRef.current += 1; }, []);
  const [dataset, setDataset] = useState(null);
  const [filename, setFilename] = useState('');
  const [fileDigest, setFileDigest] = useState(null);
  const [fileBytes, setFileBytes] = useState(0);
  const [digestError, setDigestError] = useState('');
  const [chartColumn, setChartColumn] = useState('');
  const [figureLabels, setFigureLabels] = useState({ title: '', yAxisLabel: '' });
  const [figureError, setFigureError] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [comparisonColumns, setComparisonColumns] = useState([]);
  const [minimumCellSize, setMinimumCellSize] = useState(DATA_LAB_DEFAULT_MINIMUM_CELL_SIZE);
  const [catalogSnapshot, setCatalogSnapshot] = useState({ owner: '', entries: [] });
  const [confidenceLevel, setConfidenceLevel] = useState(0.95);
  const [testColumn, setTestColumn] = useState('');
  const [testNullMean, setTestNullMean] = useState('0');
  const [catalogError, setCatalogError] = useState('');
  const [catalogStatus, setCatalogStatus] = useState('');
  const [confirmCatalogClear, setConfirmCatalogClear] = useState(false);
  const catalogOwner = user?.id || '';
  const catalogEntries = getResearchCatalogEntriesForOwner(catalogSnapshot, catalogOwner);
  const [catalogLoading, setCatalogLoading] = useState(false);
  useEffect(() => {
    let active = true;
    setCatalogStatus('');
    setCatalogError('');
    setConfirmCatalogClear(false);
    if (!catalogOwner) {
      setCatalogError('Sign in to access your cloud catalog.');
      return () => { active = false; };
    }
    setCatalogLoading(true);
    base44.entities.ResearchDataset.list('-created_date', 100, catalogOwner)
      .then((rows) => {
        if (active) setCatalogSnapshot({
          owner: catalogOwner,
          entries: rows.map((row) => normalizeResearchCatalogEntry({ ...row, addedAt: row.addedAt || row.created_date })),
        });
      })
      .catch((cause) => { if (active) setCatalogError(cause.message || 'The cloud catalog could not be loaded.'); })
      .finally(() => { if (active) setCatalogLoading(false); });
    return () => { active = false; };
  }, [catalogOwner]);
  const summaries = useMemo(() => summarizeResearchData(dataset, { minimumCellSize, confidenceLevel }), [dataset, minimumCellSize, confidenceLevel]);
  const quality = useMemo(() => dataset ? auditResearchDataQuality(dataset) : null, [dataset]);
  const numericColumns = summaries.filter((summary) => summary.type === 'numeric').map((summary) => summary.column);
  const selectedTestColumn = numericColumns.includes(testColumn) ? testColumn : numericColumns[0] || '';
  const oneSampleTest = useMemo(
    () => selectedTestColumn
      ? oneSampleTTest(dataset, selectedTestColumn, testNullMean, { minimumCellSize, confidenceLevel })
      : { available: false, reason: 'Choose a dataset with a numeric column.' },
    [dataset, selectedTestColumn, testNullMean, minimumCellSize, confidenceLevel],
  );
  const comparableColumns = summaries.filter((summary) => summary.type === 'numeric' || summary.type === 'text').map((summary) => summary.column);
  const summaryByColumn = new Map(summaries.map((summary) => [summary.column, summary]));
  const selectedComparisonColumns = [
    comparableColumns.includes(comparisonColumns[0]) ? comparisonColumns[0] : comparableColumns[0] || '',
    comparableColumns.includes(comparisonColumns[1]) && comparisonColumns[1] !== (comparableColumns.includes(comparisonColumns[0]) ? comparisonColumns[0] : comparableColumns[0])
      ? comparisonColumns[1]
      : comparableColumns.find((column) => column !== (comparableColumns.includes(comparisonColumns[0]) ? comparisonColumns[0] : comparableColumns[0])) || '',
  ];
  const comparison = useMemo(
    () => {
      if (!selectedComparisonColumns.every(Boolean)) return null;
      const firstType = summaryByColumn.get(selectedComparisonColumns[0])?.type;
      const secondType = summaryByColumn.get(selectedComparisonColumns[1])?.type;
      if (firstType === 'numeric' && secondType === 'numeric') {
        return compareResearchNumericColumns(dataset, ...selectedComparisonColumns, { minimumCellSize });
      }
      if (firstType === 'numeric' && secondType === 'text') {
        return summarizeResearchNumericByCategory(dataset, selectedComparisonColumns[0], selectedComparisonColumns[1], { minimumGroupSize: minimumCellSize });
      }
      if (firstType === 'text' && secondType === 'numeric') {
        return summarizeResearchNumericByCategory(dataset, selectedComparisonColumns[1], selectedComparisonColumns[0], { minimumGroupSize: minimumCellSize });
      }
      return { available: false, reason: 'Choose two numeric variables or one numeric and one categorical variable.' };
    },
    [dataset, selectedComparisonColumns[0], selectedComparisonColumns[1], minimumCellSize],
  );
  const selectedChartColumn = numericColumns.includes(chartColumn) ? chartColumn : numericColumns[0] || '';
  const chartRows = useMemo(
    () => getResearchDataChartRows(dataset, selectedChartColumn),
    [dataset, selectedChartColumn],
  );
  const plottedRows = chartRows.slice(0, 80);
  const plot = { left: 54, top: 12, width: 730, height: 216 };
  const chartScale = researchFigureScale(plottedRows);
  const zeroY = p…3851 tokens truncated…catalog metadata?</h3>
          <p id="clear-catalog-description" className="mt-1 text-sm text-muted-foreground">This removes {catalogEntries.length} cloud metadata entries for this account. It does not affect source files or analysis data.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setConfirmCatalogClear(false)} className="min-h-10 rounded-lg border border-border px-3 text-sm">Cancel</button>
            <button type="button" onClick={deleteCatalog} className="min-h-10 rounded-lg bg-destructive px-3 text-sm font-semibold text-destructive-foreground">Confirm clear catalog</button>
          </div>
        </div>}
        {catalogError && <p role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{catalogError}</p>}
        {catalogStatus && <p role="status" className="mt-3 text-sm text-muted-foreground">{catalogStatus}</p>}
        {catalogLoading ? <p role="status" className="mt-4 text-sm text-muted-foreground">Loading your cloud catalog…</p> : catalogEntries.length ? (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {catalogEntries.map((entry) => (
              <li key={entry.id} className="min-w-0 rounded-xl border border-border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="break-words text-sm font-semibold">{entry.fileName}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{numberFormat.format(entry.rowCount)} rows · {entry.columnCount} columns · {numberFormat.format(entry.byteLength)} bytes</p>
                    <p className="mt-1 text-xs text-muted-foreground">Saved {new Date(entry.addedAt).toLocaleString()}</p>
                    {entry.sha256 && <code className="mt-2 block break-all text-[11px] text-muted-foreground">SHA-256 · {entry.sha256}</code>}
                    {!entry.sha256 && <p className="mt-2 text-[11px] text-muted-foreground">File fingerprint unavailable when saved.</p>}
                  </div>
                  <button type="button" onClick={() => deleteCatalogEntry(entry.id)} aria-label={`Remove ${entry.fileName} from catalog`} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-border px-2 text-xs hover:bg-secondary">
                    <Trash2 size={14} aria-hidden="true" /> Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : !catalogError ? (
          <p className="mt-4 rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">No catalog entries yet. Open a CSV and choose “Save metadata to Data Catalog” to sync its metadata to your EYLO workspace.</p>
        ) : null}
      </section>

      {dataset && (
        <>
          <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="summary-title">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="summary-title" className="text-lg font-semibold">Column summary</h2>
                <p className="mt-1 text-sm text-muted-foreground">Blank cells count as missing. Variance and SD use n−1; quartiles use type 7. Adjusted skewness needs n≥3 and unbiased excess kurtosis n≥4; both are undefined for constant data.</p>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Mean interval level
                  <select value={confidenceLevel} onChange={(event) => setConfidenceLevel(Number(event.target.value))} className="min-h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground" aria-label="Mean interval confidence level">
                    {DATA_LAB_CONFIDENCE_LEVELS.map((level) => <option key={level} value={level}>{Math.round(level * 100)}%</option>)}
                  </select>
                </label>
                <button type="button" onClick={handleExport} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary">
                  <Download size={15} aria-hidden="true" /> Export summary CSV
                </button>
              </div>
            </div>
            <p role="note" className="mt-3 text-xs leading-5 text-muted-foreground">Numeric summaries below k={minimumCellSize} are masked in this table and export. The Student’s t interval estimates a population mean under independent, representative sampling and a roughly normal sampling distribution; these assumptions are not tested here. An interval is not a significance or causal claim. An aggregate-only export is not guaranteed to be anonymous.</p>
            <div className="mt-4 overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[1680px] border-collapse text-left text-sm">
                <thead className="bg-secondary/60 text-xs text-muted-foreground">
                  <tr>{['Column', 'Type', 'Rows', 'Missing', 'Distinct', 'Mean', 'Median', 'Mode(s)', 'Min', 'Max', 'Range', 'Sample variance', 'Sample SD', 'Standard error', 'Q1', 'Q3', 'IQR', 'Raw median absolute deviation', 'Adjusted skewness', 'Unbiased excess kurtosis', `${Math.round(confidenceLevel * 100)}% mean CI`].map((heading) => <th key={heading} scope="col" className="p-3 font-semibold">{heading}</th>)}</tr>
                </thead>
                <tbody>
                  {summaries.map((summary) => (
                    <tr key={summary.column} className="border-t border-border">
                      <th scope="row" className="max-w-56 break-words p-3 font-medium">{summary.column}</th>
                      <td className="p-3 capitalize">{summary.type}</td>
                      <td className="p-3">{summary.statisticsSuppressed ? '—' : summary.rows}</td>
                      <td className="p-3">{summary.statisticsSuppressed ? '—' : summary.missing}</td>
                      <td className="p-3">{summary.statisticsSuppressed ? '—' : summary.distinct}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.mean)}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.median)}</td>
                      <td className="p-3">{summary.statistics?.modes?.length ? summary.statistics.modes.map(displayNumber).join(', ') : '—'}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.min)}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.max)}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.range)}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.sampleVariance)}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.sampleStandardDeviation)}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.standardError)}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.firstQuartile)}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.thirdQuartile)}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.interquartileRange)}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.medianAbsoluteDeviation)}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.skewness)}</td>
                      <td className="p-3">{displayNumber(summary.statistics?.excessKurtosis)}</td>
                      <td className="p-3 tabular-nums" title={summary.statistics?.meanConfidenceInterval?.available ? summary.statistics.meanConfidenceInterval.method : summary.statistics?.meanConfidenceInterval?.reason}>
                        {summary.statistics?.meanConfidenceInterval?.available
                          ? `${displayNumber(summary.statistics.meanConfidenceInterval.lower)} to ${displayNumber(summary.statistics.meanConfidenceInterval.upper)}`
                          : summary.type === 'numeric' && !summary.statisticsSuppressed ? 'Not estimable' : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {quality && (
            <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="data-quality-title">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 id="data-quality-title" className="text-lg font-semibold">Missing-data and consistency audit</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Descriptive, local-only review. No missing values are imputed and identical rows are not automatically deleted.</p>
                </div>
                <button type="button" onClick={exportQualityReport}
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary">
                  <Download size={15} aria-hidden="true" /> Export quality JSON
                </button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Complete rows', count: quality.completeRows },
                  { label: 'Incomplete rows', count: quality.incompleteRows },
                  { label: 'Fully missing rows', count: quality.entirelyMissingRows },
                  { label: 'Additional identical rows', count: quality.identicalAdditionalRows },
                ].map(({ label, count }) => (
                  <div key={label} className="rounded-lg border border-border p-3">
                    <p className="text-xl font-bold tabular-nums">{numberFormat.format(count)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 overflow-x-auto rounded-lg border border-border">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="bg-secondary/60 text-xs text-muted-foreground">
                    <tr><th className="p-3">Column</th><th className="p-3">Present</th><th className="p-3">Missing</th><th className="p-3">Missing %</th><th className="p-3">Observation</th></tr>
                  </thead>
                  <tbody>
                    {quality.columns.map(item => (
                      <tr key={item.column} className="border-t border-border">
                        <th scope="row" className="break-words p-3 font-medium">{item.column}</th>
                        <td className="p-3 tabular-nums">{item.present}</td>
                        <td className="p-3 tabular-nums">{item.missing}</td>
                        <td className="p-3 tabular-nums">{item.missingPercent}%</td>
                        <td className="p-3 text-xs text-muted-foreground">
                          {item.allMissing ? 'No observed values' : item.constantAmongPresent ? 'Constant among observed values' : 'No simple flag'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {quality.notes.length > 0 && (
                <ul className="mt-3 list-inside list-disc space-y-1 text-xs text-amber-600 dark:text-amber-400">
                  {quality.notes.map(note => <li key={note}>{note}</li>)}
                </ul>
              )}
              <p className="mt-3 text-xs text-muted-foreground">{quality.disclaimer} The JSON export includes column names and aggregates but no raw dataset rows.</p>
            </section>
          )}

          <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="one-sample-test-title">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="one-sample-test-title" className="text-lg font-semibold">One-sample mean test</h2>
                <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Compare one numeric sample mean with a specified null value using a two-sided Student’s t test.</p>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Numeric column
                  <select aria-label="One-sample test numeric column" value={selectedTestColumn} onChange={(event) => setTestColumn(event.target.value)} disabled={!numericColumns.length} className="min-h-10 min-w-40 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
                    {numericColumns.map((column) => <option key={column} value={column}>{column}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Null mean (H₀)
                  <input aria-label="Null mean" type="number" step="any" value={testNullMean} onChange={(event) => setTestNullMean(event.target.value)} className="min-h-10 w-36 rounded-lg border border-border bg-background px-3 text-sm text-foreground" />
                </label>
                <button type="button" onClick={exportOneSampleTest} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary">
                  <Download size={15} aria-hidden="true" /> Export test CSV
                </button>
              </div>
            </div>
            {oneSampleTest.available ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" role="status" aria-live="polite">
                <div className="rounded-lg border border-border p-4"><p className="text-xs text-muted-foreground">Complete observations used</p><p className="mt-1 text-2xl font-semibold tabular-nums">{numberFormat.format(oneSampleTest.count)}</p></div>
                <div className="rounded-lg border border-border p-4"><p className="text-xs text-muted-foreground">t statistic (df)</p><p className="mt-1 text-2xl font-semibold tabular-nums">{displayNumber(oneSampleTest.statistic)} ({oneSampleTest.degreesOfFreedom})</p></div>
                <div className="rounded-lg border border-border p-4"><p className="text-xs text-muted-foreground">Two-sided p-value</p><p className="mt-1 text-2xl font-semibold tabular-nums">{oneSampleTest.pValue < 0.001 ? '<0.001' : displayNumber(oneSampleTest.pValue)}</p></div>
                <div className="rounded-lg border border-border p-4"><p className="text-xs text-muted-foreground">Cohen’s d</p><p className="mt-1 text-2xl font-semibold tabular-nums">{displayNumber(oneSampleTest.cohensD)}</p></div>
                <div className="rounded-lg border border-border p-4 sm:col-span-2"><p className="text-xs text-muted-foreground">Mean difference (sample − null)</p><p className="mt-1 text-lg font-semibold tabular-nums">{displayNumber(oneSampleTest.meanDifference)}</p></div>
                <div className="rounded-lg border border-border p-4 sm:col-span-2"><p className="text-xs text-muted-foreground">{Math.round(confidenceLevel * 100)}% CI for mean difference</p><p className="mt-1 text-lg font-semibold tabular-nums">{displayNumber(oneSampleTest.confidenceInterval.lower)} to {displayNumber(oneSampleTest.confidenceInterval.upper)}</p></div>
                <div className="space-y-1 text-xs leading-5 text-muted-foreground sm:col-span-2 xl:col-span-4">
                  <p><strong className="font-semibold text-foreground">H₀:</strong> {oneSampleTest.nullHypothesis} <strong className="font-semibold text-foreground">H₁:</strong> {oneSampleTest.alternativeHypothesis}</p>
                  <p>Assumptions are not tested: observations should be independent and representative, with an approximately normal population distribution especially for small samples. A p-value does not measure effect importance; evaluate the confidence interval and Cohen’s d in context. This test does not establish causation.</p>
                  {oneSampleTest.skipped > 0 && <p>{numberFormat.format(oneSampleTest.skipped)} blank or non-numeric rows were excluded.</p>}
                  <p>Aggregate-only export is not guaranteed to be anonymous.</p>
                </div>
              </div>
            ) : <p role="status" className="mt-4 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">{oneSampleTest.reason}</p>}
          </section>

          <PairedTest dataset={dataset} numericColumns={numericColumns} minimumCellSize={minimumCellSize} confidenceLevel={confidenceLevel} />
          <WilcoxonTest dataset={dataset} numericColumns={numericColumns} minimumCellSize={minimumCellSize} />
          <IndependentTest dataset={dataset} numericColumns={numericColumns} minimumCellSize={minimumCellSize} confidenceLevel={confidenceLevel} />
          <AnovaTest dataset={dataset} numericColumns={numericColumns} minimumCellSize={minimumCellSize} />
          <MannWhitneyTest dataset={dataset} numericColumns={numericColumns} minimumCellSize={minimumCellSize} />
          <LinearRegression dataset={dataset} numericColumns={numericColumns} minimumCellSize={minimumCellSize} confidenceLevel={confidenceLevel} />

          <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="comparison-title">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="comparison-title" className="text-lg font-semibold">Compare variables</h2>
                <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Compare two numeric variables or summarize a numeric variable across observed categories. Results are descriptive and do not adjust for other variables.</p>
              </div>
              {comparableColumns.length >= 2 && (
                <div className="flex flex-wrap gap-3">
                  {[0, 1].map((index) => (
                    <label key={index} className="grid gap-1 text-xs font-medium text-muted-foreground">
                      Variable {index + 1}
                      <select
                        aria-label={`Comparison variable ${index + 1}`}
                        value={selectedComparisonColumns[index]}
                        onChange={(event) => setComparisonColumns((current) => {
                          const next = [...selectedComparisonColumns];
                          next[index] = event.target.value;
                          return next;
                        })}
                        className="min-h-10 min-w-40 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
                      >
                        {comparableColumns.filter((column) => column === selectedComparisonColumns[index] || column !== selectedComparisonColumns[1 - index]).map((column) => (
                          <option key={column} value={column}>{column} ({summaryByColumn.get(column)?.type})</option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                    Minimum cell size (k)
                    <select aria-label="Minimum disclosure cell size" value={minimumCellSize} onChange={(event) => setMinimumCellSize(Number(event.target.value))} className="min-h-10 min-w-40 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
                      {DATA_LAB_DISCLOSURE_THRESHOLDS.map((value) => <option key={value} value={value}>{value === 1 ? '1 (no small-cell suppression)' : `${value} observations`}</option>)}
                    </select>
                  </label>
                </div>
              )}
            </div>
            <p role="note" className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs leading-5 text-muted-foreground">
              Numeric summaries and grouped cells below k={minimumCellSize} are masked in tables and exports; lower k values disclose more detail. This threshold does not mask source rows in the local preview or individual points in the sampled chart. Dataset contents stay in this browser. CSV exports contain aggregate statistics only, never source rows, but aggregate-only output does not guarantee anonymity. The deterministic chart sample is capped at 500 and may omit rare patterns or outliers; correlations use all complete pairs. These are descriptive analyses: no p-values, population inference, or causal conclusions are calculated.
            </p>
            {comparableColumns.length < 2 ? (
              <p className="mt-4 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">At least two non-empty columns are needed for comparison.</p>
            ) : comparison?.available && comparison.kind === 'pearson-correlation' ? (
              <>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" role="status" aria-live="polite">
                <div className="rounded-lg border border-border p-4">
                  <p className="text-xs text-muted-foreground">Pearson correlation, r</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{numberFormat.format(comparison.pearsonR)}</p>
                </div>
                <div className="rounded-lg border border-border p-4">
                  <p className="text-xs text-muted-foreground">Spearman rank correlation, ρ</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{displayNumber(comparison.spearmanRho)}</p>
                </div>
                <div className="rounded-lg border border-border p-4">
                  <p className="text-xs text-muted-foreground">Kendall rank correlation, τ-b</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{displayNumber(comparison.kendallTauB)}</p>
                </div>
                <div className="rounded-lg border border-border p-4">
                  <p className="text-xs text-muted-foreground">Complete pairs used</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{numberFormat.format(comparison.pairs)}</p>
                </div>
                <div className="rounded-lg border border-border p-4">
                  <p className="text-xs text-muted-foreground">Rows skipped for blanks or non-numeric cells</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{numberFormat.format(comparison.incomplete)}</p>
                </div>
                <p className="text-xs leading-5 text-muted-foreground sm:col-span-2 xl:col-span-5">Pearson r measures linear association; Spearman ρ measures monotonic association using average ranks for ties; Kendall τ-b measures ordinal association with correction for ties. All three use every complete pair, not just plotted points. They are descriptive, not inferential tests or causal estimates. The deterministic value-hash sample can omit rare patterns and outliers.</p>
                <div className="sm:col-span-3">
                  {comparisonExportControl}
                </div>
              </div>
              {comparison.scatterSample?.length > 0 && (
                <div className="mt-6 rounded-xl border border-border p-3 sm:p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-semibold">Pairwise pattern</h3>
                    <p className="text-xs text-muted-foreground">
                      Showing {numberFormat.format(comparison.scatterSampleSize)} of {numberFormat.format(comparison.pairs)} complete pairs with a deterministic value-hash sample; all three correlations use all pairs.
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {selectedComparisonColumns[0]}: {displayNumber(comparison.firstMin)} to {displayNumber(comparison.firstMax)} · {selectedComparisonColumns[1]}: {displayNumber(comparison.secondMin)} to {displayNumber(comparison.secondMax)}
                  </p>
                  <svg className="mt-3 h-72 w-full" viewBox="0 0 640 310" role="img" aria-label={`Scatter plot of ${selectedComparisonColumns[0]} against ${selectedComparisonColumns[1]} using a sample of ${comparison.scatterSample.length} complete rows`}>
                    <title>Sampled paired values</title>
                    {[0, 0.5, 1].map(tick => {
                      const y = 16 + ((1 - tick) * 220);
                      return <line key={tick} x1="64" y1={y} x2="604" y2={y} stroke="hsl(var(--border))" strokeDasharray="4 4" />;
                    })}
                    <line x1="64" y1="236" x2="604" y2="236" stroke="currentColor" strokeOpacity="0.5" />
                    <line x1="64" y1="16" x2="64" y2="236" stroke="currentColor" strokeOpacity="0.5" />
                    {comparison.scatterSample.map(point => (
                      <circle key={point.row} cx={64 + point.xPosition * 540} cy={16 + (1 - point.yPosition) * 220} r="3.5" fill="hsl(var(--primary))" fillOpacity="0.75">
                        <title>Row {point.row}: {selectedComparisonColumns[0]} {numberFormat.format(point.first)}, {selectedComparisonColumns[1]} {numberFormat.format(point.second)}</title>
                      </circle>
                    ))}
                    <text x="64" y="252" textAnchor="start" fontSize="10" fill="currentColor">{displayNumber(comparison.firstMin)}</text>
                    <text x="334" y="252" textAnchor="middle" fontSize="10" fill="currentColor">{displayNumber((comparison.firstMin / 2) + (comparison.firstMax / 2))}</text>
                    <text x="604" y="252" textAnchor="end" fontSize="10" fill="currentColor">{displayNumber(comparison.firstMax)}</text>
                    <text x="334" y="275" textAnchor="middle" fontSize="12" fill="currentColor">{selectedComparisonColumns[0]}</text>
                    <text x="16" y="126" textAnchor="middle" fontSize="12" fill="currentColor" transform="rotate(-90 16 126)">{selectedComparisonColumns[1]}</text>
                    <text x="48" y="22" textAnchor="end" fontSize="10" fill="currentColor">{displayNumber(comparison.secondMax)}</text>
                    <text x="48" y="130" textAnchor="end" fontSize="10" fill="currentColor">{displayNumber((comparison.secondMin / 2) + (comparison.secondMax / 2))}</text>
                    <text x="48" y="239" textAnchor="end" fontSize="10" fill="currentColor">{displayNumber(comparison.secondMin)}</text>
                  </svg>
                  <div className="sr-only">
                    <table><caption>All {comparison.scatterSampleSize} displayed sampled values for {selectedComparisonColumns[0]} and {selectedComparisonColumns[1]}</caption><thead><tr><th>Source row</th><th>{selectedComparisonColumns[0]}</th><th>{selectedComparisonColumns[1]}</th></tr></thead><tbody>{comparison.scatterSample.map(point => <tr key={point.row}><td>{point.row}</td><td>{point.first}</td><td>{point.second}</td></tr>)}</tbody></table>
                  </div>
                </div>
              )}
              </>
            ) : comparison?.available && comparison.kind === 'numeric-by-category' ? (
              <div className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-3" role="status" aria-live="polite">
                  <div className="rounded-lg border border-border p-4"><p className="text-xs text-muted-foreground">Complete numeric-category observations</p><p className="mt-1 text-2xl font-semibold tabular-nums">{comparison.pairs == null ? 'Suppressed' : numberFormat.format(comparison.pairs)}</p></div>
                  <div className="rounded-lg border border-border p-4"><p className="text-xs text-muted-foreground">Rows skipped</p><p className="mt-1 text-2xl font-semibold tabular-nums">{comparison.incomplete == null ? 'Suppressed' : numberFormat.format(comparison.incomplete)}</p></div>
                  <div className="rounded-lg border border-border p-4"><p className="text-xs text-muted-foreground">Observed categories</p><p className="mt-1 text-2xl font-semibold tabular-nums">{comparison.totalGroups == null ? 'Some suppressed' : numberFormat.format(comparison.totalGroups)}</p></div>
                  <p className="text-xs leading-5 text-muted-foreground sm:col-span-3">Group summaries are descriptive. Missing/non-numeric rows are excluded; no imputation, population inference, significance test, or causal conclusion is performed.</p>
                </div>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="bg-secondary/60 text-xs text-muted-foreground"><tr>{['Category', 'n', 'Mean', 'Median', 'Sample SD', 'Minimum', 'Maximum'].map(label => <th key={label} scope="col" className="p-3 font-semibold">{label}</th>)}</tr></thead>
                    <tbody>{comparison.groups.map(group => (
                      <tr key={group.category} className="border-t border-border">
                        <th scope="row" className="max-w-64 break-words p-3 font-medium">{group.category}</th>
                        <td className="p-3 tabular-nums">{numberFormat.format(group.count)}</td>
                        <td className="p-3 tabular-nums">{displayNumber(group.mean)}</td>
                        <td className="p-3 tabular-nums">{displayNumber(group.median)}</td>
                        <td className="p-3 tabular-nums">{displayNumber(group.sampleStandardDeviation)}</td>
                        <td className="p-3 tabular-nums">{displayNumber(group.min)}</td>
                        <td className="p-3 tabular-nums">{displayNumber(group.max)}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
                {comparison.hasSuppressedGroups && <p role="status" className="text-xs text-muted-foreground">Small groups below k={comparison.minimumGroupSize} are omitted without showing their labels, counts, or numeric summaries.</p>}
                {comparison.groupsTruncated && (comparison.omittedGroups == null
                  ? <p className="text-xs text-muted-foreground">Additional publishable categories are omitted because the table is limited to 50 rows; omitted counts are hidden while small groups are suppressed.</p>
                  : <p className="text-xs text-muted-foreground">Showing the 50 most frequent of {numberFormat.format(comparison.totalGroups)} categories. {numberFormat.format(comparison.omittedGroups)} less frequent categories ({numberFormat.format(comparison.omittedObservations)} observations) are included in the complete observation count but omitted from this table.</p>)}
                {comparisonExportControl}
              </div>
            ) : (
              <p role="status" className="mt-4 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">{comparison?.reason || 'Choose two numeric columns.'}</p>
            )}
          </section>

          <section className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(18rem,0.75fr)]">
            <div className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="chart-title">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 id="chart-title" className="text-lg font-semibold">Explore numeric values</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Rows are shown in file order; missing values are skipped.</p>
                </div>
                {numericColumns.length > 0 && (
                  <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                    Numeric column
                    <select aria-label="Numeric column" value={selectedChartColumn} onChange={(event) => { setChartColumn(event.target.value); setFigureLabels({ title: '', yAxisLabel: '' }); setFigureError(''); }} className="min-h-10 min-w-40 rounded-lg border border-border bg-background px-3 text-sm text-foreground">
                      {numericColumns.map((column) => <option key={column} value={column}>{column}</option>)}
                    </select>
                  </label>
                )}
              </div>
              {selectedChartColumn ? (
                <div className="mt-4">
                  <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">Figure title<input aria-label="Figure title" maxLength={200} value={figureLabels.title} placeholder={displayedFigureTitle} onChange={event => setFigureLabels(previous => ({ ...previous, title: event.target.value }))} className="block w-full rounded-lg border border-border bg-background p-2" /></label><label className="text-sm">Y-axis label or units<input aria-label="Y-axis label or units" maxLength={200} value={figureLabels.yAxisLabel} placeholder={displayedFigureYAxis} onChange={event => setFigureLabels(previous => ({ ...previous, yAxisLabel: event.target.value }))} className="block w-full rounded-lg border border-border bg-background p-2" /></label></div>
                  <p className="mt-2 text-xs text-muted-foreground">Labels change the figure only; EYLO does not convert or verify dataset units. Export includes only the displayed numeric rows.</p>
                  <p className="mt-2 text-center text-sm font-medium">{displayedFigureTitle} · {displayedFigureYAxis}</p>
                  <button type="button" disabled={!plottedRows.length} onClick={exportFigure} className="mt-2 rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-50">Export editable SVG</button>
                  {figureError && <p role="alert" className="mt-2 text-sm text-destructive">{figureError}</p>}
                  <svg className="h-72 w-full overflow-visible" viewBox="0 0 800 270" role="img" aria-label={`Bar chart of ${displayedFigureYAxis} by row number`} preserveAspectRatio="none">
                    <title>{displayedFigureTitle}</title>
                    {[0, 1, 2, 3, 4].map((tick) => {
                      const value = chartScale.tick(tick);
                      const y = plot.top + ((tick / 4) * plot.height);
                      return <g key={tick}><line x1={plot.left} y1={y} x2={plot.left + plot.width} y2={y} stroke="hsl(var(--border))" strokeDasharray="4 4" /><text x={plot.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill="currentColor">{value === 0 ? '0' : value.toExponential(3)}</text></g>;
                    })}
                    <line x1={plot.left} y1={zeroY} x2={plot.left + plot.width} y2={zeroY} stroke="currentColor" strokeOpacity="0.45" />
                    {plottedRows.map(({ row, value }, index) => {
                      const bar = chartScale.bar(value);
                      const y = plot.top + bar.top * plot.height;
                      const height = bar.height * plot.height;
                      return <rect key={row} x={plot.left + (index * barStep) + ((barStep - barWidth) / 2)} y={y} width={barWidth} height={height} rx="2" fill="hsl(var(--primary))"><title>Row {row}: {value}</title></rect>;
                    })}
                    {plottedRows.length > 0 && [...new Set([0, Math.floor((plottedRows.length - 1) / 2), plottedRows.length - 1])].map((index) => {
                      const { row } = plottedRows[index];
                      return <text key={index} x={plot.left + (index * barStep) + (barStep / 2)} y="250" textAnchor="middle" fontSize="11" fill="currentColor">{row}</text>;
                    })}
                    <text x={plot.left + (plot.width / 2)} y="267" textAnchor="middle" fontSize="11" fill="currentColor">Row number</text>
                  </svg>
                  <div className="sr-only">
                    <table><caption>{selectedChartColumn} chart values by row</caption><thead><tr><th>Row</th><th>Value</th></tr></thead><tbody>{plottedRows.map(({ row, value }) => <tr key={row}><td>{row}</td><td>{value}</td></tr>)}</tbody></table>
                  </div>
                </div>
              ) : <p className="mt-4 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No numeric column is available to chart.</p>}
              {chartRows.length > plottedRows.length && selectedChartColumn && <p className="mt-2 text-xs text-muted-foreground">Chart shows the first {plottedRows.length} numeric values for readability.</p>}
            </div>

            <aside className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="steps-title">
              <h2 id="steps-title" className="text-lg font-semibold">Analysis steps</h2>
              <p className="mt-1 text-sm text-muted-foreground">Use these settings to reproduce the summaries.</p>
              <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-foreground">
                <li>Read the first non-empty row as column headers.</li>
                <li>Use comma delimiters and standard double-quote escaping.</li>
                <li>Trim whitespace; blank cells are missing.</li>
                <li>Treat a column as numeric only when every present cell is a finite decimal or exponent value.</li>
                <li>Compute mean, median, all tied modes, range, sample variance and standard deviation (n−1 denominator), standard error, type 7 quartiles/IQR, raw median absolute deviation, adjusted Fisher–Pearson skewness (n≥3), unbiased excess kurtosis (n≥4), and selectable Student’s t mean intervals.</li>
              </ol>
              <p className="mt-4 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">These calculations describe the uploaded rows. They do not test a hypothesis or establish scientific significance.</p>
            </aside>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="preview-title">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 id="preview-title" className="text-lg font-semibold">Data preview</h2>
                <p className="mt-1 text-sm text-muted-foreground">Previewing the first {Math.min(dataset.rows.length, 100)} of {numberFormat.format(dataset.rows.length)} rows.</p>
              </div>
            </div>
            <div className="mt-4 max-h-[28rem] overflow-auto rounded-lg border border-border">
              <table className="w-full min-w-max border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-secondary text-foreground"><tr>{dataset.headers.map((header) => <th key={header} scope="col" className="max-w-64 p-3 font-semibold">{header}</th>)}</tr></thead>
                <tbody>
                  {dataset.rows.slice(0, 100).map((row, rowIndex) => (
                    <tr key={rowIndex} className="border-t border-border align-top">
                      {row.map((cell, cellIndex) => <td key={`${rowIndex}-${cellIndex}`} className="max-w-64 break-words p-3">{cell || <span className="text-muted-foreground" aria-label="Missing value">—</span>}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
