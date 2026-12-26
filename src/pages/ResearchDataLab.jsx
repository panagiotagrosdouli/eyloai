import React, { useEffect, useMemo, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { BarChart3, Database, Download, FileSpreadsheet, LockKeyhole, RotateCcw, Trash2, Upload } from 'lucide-react';
import { getUsableSession } from '@/lib/supabaseClient';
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
import { auditResearchDataQuality, prepareQualityAuditExport } from '@/lib/research-data-quality.mjs';
import { sha256ResearchFile, buildResearchDataProvenance } from '@/lib/research-data-provenance.mjs';
import { exportResearchCatalogJson, getResearchCatalogEntriesForOwner, normalizeResearchCatalogEntry, verifyResearchCatalogRows, verifyResearchCatalogSave, verifyResearchCatalogDelete, verifyResearchCatalogRefresh, compareResearchCatalogFingerprint } from '@/lib/research-catalog.mjs';
import { researchLinearRegression, exportResearchRegressionCsv } from '@/lib/research-data-regression.mjs';
import LogisticRegression from '@/components/research-data/LogisticRegression.jsx';
import CommonEffectMetaAnalysis from '@/components/research-data/CommonEffectMetaAnalysis.jsx';
import DatasetDiscovery from '@/components/research-data/DatasetDiscovery.jsx';
import ResearchNotebookExport from '@/components/research-data/ResearchNotebookExport.jsx';
import ResearchPowerPlanner from '@/components/research-data/ResearchPowerPlanner.jsx';
import ResearchAllocationPlanner from '@/components/research-data/ResearchAllocationPlanner.jsx';
import ResearchClusterPlanner from '@/components/research-data/ResearchClusterPlanner.jsx';
import ResearchMultiplicity from '@/components/research-data/ResearchMultiplicity.jsx';

import { buildResearchFigureSvg, researchFigureScale, defaultResearchFigureTitle } from '@/lib/research-figure.mjs';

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

function BiostatisticsReview({ result, ownerId, confidenceLevel }) {
  const request = useRef(null);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  useEffect(() => () => { request.current?.abort(); request.current = null; }, []);
  async function review() {
    if (!ownerId || !result.available || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); setAnswer(''); setError('');
    const timer = window.setTimeout(() => controller.abort(), 90000);
    try {
      await getUsableSession({ required: true, validate: true, expectedUserId: ownerId, signal: controller.signal });
      if (controller.signal.aborted) return;
      const aggregate = { method: 'two-sided one-sample t-test', n: result.count, t: result.statistic, df: result.degreesOfFreedom, p: result.pValue, effect: result.cohensD, meanDifference: result.meanDifference, confidenceLevel, lower: result.confidenceInterval.lower, upper: result.confidenceInterval.upper };
      const response = await base44.integrations.Core.InvokeLLM({ expected_user_id: ownerId, signal: controller.signal, stream: false, enable_project_tools: false, prompt: 'Interpret these precomputed aggregate statistics. Do not recalculate or invent numbers. Explain effect size, uncertainty, assumptions not tested, and why significance does not establish causality or practical importance. No clinical advice. Use only these results: ' + JSON.stringify(aggregate) });
      await getUsableSession({ required: true, validate: true, expectedUserId: ownerId, signal: controller.signal });
      if (request.current !== controller || controller.signal.aborted) return;
      const value = typeof response === 'string' ? response : String(response?.text || '');
      if (!value.trim()) throw new Error('No interpretation returned.');
      setAnswer(value);
    } catch (failure) { if (request.current === controller && !controller.signal.aborted) setError(failure?.message || 'Interpretation unavailable.'); }
    finally { window.clearTimeout(timer); if (request.current === controller) { request.current = null; setBusy(false); if (controller.signal.aborted) setError('Interpretation cancelled or timed out.'); } }
  }
  return <section className="mt-4 rounded-xl border border-border p-4">
    <h3 className="text-sm font-semibold">EYRA biostatistics interpretation</h3>
    <p className="mt-2 text-xs text-muted-foreground">Optional AI review sends only the displayed aggregate test statistics, not raw rows or variable names. Aggregates may still be sensitive. Review the results before sharing.</p>
    <button type="button" disabled={busy || !ownerId} onClick={() => void review()} className="mt-3 min-h-11 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50">{busy ? 'Interpreting…' : 'Interpret with EYRA'}</button>
    {busy && <button type="button" onClick={() => request.current?.abort()} className="ml-3 text-sm underline">Cancel</button>}
    {error && <p role="alert" className="mt-3 text-sm">{error}</p>}
    {answer && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{answer}</p>}
  </section>;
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
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6" aria-labelledby="regression-title">
      <h2 id="regression-title" className="text-lg font-semibold">Linear regression</h2>
      <p className="mt-1 max-w-4xl text-sm text-muted-foreground">OLS with intercept. Select one outcome and one or more predictors. Complete cases only; coefficient p-values are unadjusted.</p>
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(12rem,1fr)_2fr]">
        <label className="grid content-start gap-1 text-xs font-medium text-muted-foreground">Outcome
          <select aria-label="Regression outcome" value={outcome} onChange={event => chooseOutcome(event.target.value)} disabled={!numericColumns.length} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
            {numericColumns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <fieldset className="grid gap-2">
          <legend className="text-xs font-medium text-muted-foreground">Predictors</legend>
          <div className="flex flex-wrap gap-2">
            {availablePredictors.map(column => <label key={column} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm">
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
        <div className="max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border">
          <table className="w-full min-w-[42rem] text-left text-sm"><caption className="sr-only">Regression coefficient estimates and confidence intervals</caption>
            <thead className="bg-secondary/60"><tr>{['Term', 'Estimate', 'SE', 't', 'Unadjusted p', `${Math.round(confidenceLevel * 100)}% CI`].map(label => <th key={label} scope="col" className="p-3 font-semibold">{label}</th>)}</tr></thead>
            <tbody>{result.coefficients.map(item => <tr key={item.term} className="border-t border-border"><th scope="row" className="p-3 font-medium">{item.term}</th><td className="p-3 tabular-nums">{displayNumber(item.estimate)}</td><td className="p-3 tabular-nums">{displayNumber(item.standardError)}</td><td className="p-3 tabular-nums">{displayNumber(item.statistic)}</td><td className="p-3 tabular-nums">{item.pValue < 0.001 ? '<0.001' : displayNumber(item.pValue)}</td><td className="p-3 tabular-nums">{displayNumber(item.confidenceInterval.lower)} to {displayNumber(item.confidenceInterval.upper)}</td></tr>)}</tbody>
          </table>
        </div>
        <section className="rounded-lg border border-border p-4" aria-labelledby="regression-diagnostics-title">
          <h3 id="regression-diagnostics-title" className="font-semibold">Residual assumption diagnostics</h3>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {[
              { label: 'Residual shape (unadjusted, descriptive)', diagnostic: result.diagnostics.residualShape },
              { label: 'Breusch–Pagan variance (classical)', diagnostic: result.diagnostics.heteroscedasticity },
            ].map(({ label, diagnostic }) => <div key={label} className="rounded-lg bg-secondary/40 p-3">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-1 text-sm font-medium">{diagnostic.available ? (diagnostic.skewness !== undefined ? `Moment skewness g₁ ${displayNumber(diagnostic.skewness)}; excess kurtosis g₂ ${displayNumber(diagnostic.excessKurtosis)}` : `${displayNumber(diagnostic.statistic)} (df ${diagnostic.degreesOfFreedom}); p=${diagnostic.pValue < 0.001 ? '<0.001' : displayNumber(diagnostic.pValue)}`) : diagnostic.reason}</dd>
            </div>)}
          </dl>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">Unadjusted residual moment skewness and excess kurtosis are descriptive only; no normality-test p-value is reported because fitted residuals are dependent and have leverage-dependent variances. Conventional OLS standard errors assume constant error variance; the Breusch–Pagan screen does not correct them. Classical finite-sample t/F inference also assumes normally distributed errors. Interpret these results with residual plots, study design, sample size and subject knowledge. Independence is not tested.</p>
        </section>
        <section className="rounded-lg border border-border p-4" aria-labelledby="regression-collinearity-title">
          <h3 id="regression-collinearity-title" className="font-semibold">Predictor collinearity (VIF)</h3>
          {result.diagnostics.multicollinearity.available ? <div className="mt-3 max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border">
            <table className="w-full text-left text-sm"><caption className="sr-only">Variance inflation factors for regression predictors</caption>
              <thead className="bg-secondary/60"><tr><th scope="col" className="p-3 font-semibold">Predictor</th><th scope="col" className="p-3 font-semibold">VIF</th></tr></thead>
              <tbody>{result.diagnostics.multicollinearity.predictors.map(item => <tr key={item.predictor} className="border-t border-border"><th scope="row" className="p-3 font-medium">{item.predictor}</th><td className="p-3 tabular-nums">{displayNumber(item.value)}</td></tr>)}</tbody>
            </table>
          </div> : <p className="mt-2 text-sm text-muted-foreground">{result.diagnostics.multicollinearity.reason}</p>}
          <p className="mt-3 text-xs leading-5 text-muted-foreground">VIF describes how linear dependence among included predictors inflates coefficient variance. It is not a hypothesis test, does not identify a causal remedy, and has no universal cutoff; interpret it with the design and predictor definitions.</p>
        </section>
        <button type="button" onClick={() => downloadCsv(exportResearchRegressionCsv(result), 'research-linear-regression.csv')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary"><Download size={15} aria-hidden="true" /> Export regression CSV</button>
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
          <select aria-label="Paired test first variable" value={a} onChange={event => setFirst(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
            {numericColumns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Second measurement
          <select aria-label="Paired test second variable" value={b} onChange={event => setSecond(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
            {numericColumns.filter(column => column !== a).map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <button type="button" disabled={!result.available} onClick={() => downloadCsv(exportPairedResearchTTestCsv(result), 'research-paired-t-test.csv')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50">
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
          <select aria-label="Wilcoxon first variable" value={a} onChange={event => setFirst(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
            {numericColumns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Second measurement
          <select aria-label="Wilcoxon second variable" value={b} onChange={event => setSecond(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
            {numericColumns.filter(column => column !== a).map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <button type="button" disabled={!result.available} onClick={() => downloadCsv(exportResearchWilcoxonCsv(result), 'research-wilcoxon.csv')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50">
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
          <select aria-label="Independent test outcome" value={a} onChange={event => setOutcome(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
            {numericColumns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Grouping variable
          <select aria-label="Independent test group" value={b} onChange={event => setGroup(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
            {groups.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Method
          <select aria-label="Independent test method" value={method} onChange={event => setMethod(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
            <option value="welch">Welch (unequal variances)</option><option value="student">Student (equal variances)</option>
          </select>
        </label>
        <button type="button" disabled={!result.available} onClick={() => downloadCsv(exportIndependentResearchTTestCsv(result), 'research-independent-t-test.csv')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50"><Download size={15} aria-hidden="true" /> Export independent test CSV</button>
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
          <select aria-label="Mann–Whitney outcome" value={a} onChange={event => setOutcome(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
            {numericColumns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Grouping variable
          <select aria-label="Mann–Whitney group" value={b} onChange={event => setGroup(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
            {groups.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <button type="button" disabled={!result.available} onClick={() => downloadCsv(exportResearchMannWhitneyCsv(result), 'research-mann-whitney.csv')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50"><Download size={15} aria-hidden="true" /> Export Mann–Whitney CSV</button>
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
          <select aria-label="Group comparison outcome" value={a} onChange={event => setOutcome(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
            {numericColumns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Grouping variable
          <select aria-label="Group comparison group" value={b} onChange={event => setGroup(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
            {groups.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Method
          <select aria-label="Group comparison method" value={method} onChange={event => setMethod(event.target.value)} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
            <option value="classical">Classical (equal variances)</option>
            <option value="welch">Welch (unequal variances)</option>
            <option value="kruskal">Kruskal–Wallis (rank-based)</option>
          </select>
        </label>
        <button type="button" disabled={!result.available} onClick={() => downloadCsv(kruskal ? exportResearchKruskalWallisCsv(csvResult) : exportResearchAnovaCsv(result), kruskal ? 'research-kruskal-wallis.csv' : 'research-anova.csv')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:opacity-50"><Download size={15} aria-hidden="true" /> Export results CSV</button>
      </div>
      {result.available ? (
        <div className="mt-4 space-y-3" role="status" aria-live="polite">
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              [kruskal ? 'H statistic (tie corrected)' : 'F statistic', displayNumber(result.statistic)], ['p-value', result.pValue < 0.001 ? '<0.001' : displayNumber(result.pValue)],
              ...(kruskal ? [['Degrees of freedom', displayNumber(result.degreesOfFreedom)], ['Tie correction', displayNumber(result.tieCorrection)]] : result.kind === 'one-way-anova' ? [['Eta squared (η²)', displayNumber(result.etaSquared)], ['Omega squared (ω²)', displayNumber(result.omegaSquared)]] : [['Numerator df', displayNumber(result.dfBetween)], ['Denominator df', displayNumber(result.dfWithin)]]),
            ].map(([label, value]) => <div key={label} className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd></div>)}
          </dl>
          {kruskal ? <><div className="max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border"><table className="w-full text-left text-sm"><caption className="p-3 text-left font-semibold">Group medians</caption><thead><tr>{['Group', 'n', 'Median'].map(label => <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead><tbody>{result.groups.map(item => <tr key={item.label} className="border-t border-border"><th scope="row" className="p-3">{item.label}</th><td className="p-3 tabular-nums">{item.count}</td><td className="p-3 tabular-nums">{displayNumber(item.median)}</td></tr>)}</tbody></table></div>
            {postHoc.available ? <div className="max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border"><table className="w-full text-left text-sm"><caption className="p-3 text-left font-semibold">Dunn pairwise comparisons (Holm adjusted)</caption><thead><tr>{['Groups', 'Mean rank difference', 'z', 'Raw p', 'Holm-adjusted p'].map(label => <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead><tbody>{postHoc.comparisons.map(item => <tr key={`${item.firstLabel}:${item.secondLabel}`} className="border-t border-border"><th scope="row" className="p-3">{item.firstLabel} vs {item.secondLabel}</th><td className="p-3 tabular-nums">{displayNumber(item.meanRankDifference)}</td><td className="p-3 tabular-nums">{displayNumber(item.z)}</td><td className="p-3 tabular-nums">{displayNumber(item.pValue)}</td><td className="p-3 tabular-nums">{displayNumber(item.adjustedPValue)}{item.significant ? ' *' : ''}</td></tr>)}</tbody></table><p className="p-3 text-xs text-muted-foreground">Two-sided pooled-rank z approximations; Holm controls family-wise error across all pairs. * Adjusted p &lt; α={postHoc.alpha}.</p></div> : result.pValue < 0.05 ? <p role="status" className="text-sm text-muted-foreground">{postHoc.reason}</p> : null}
          </> : result.kind === 'one-way-anova' ? <div className="max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border">
            <table className="w-full text-left text-sm"><caption className="p-3 text-left font-semibold">ANOVA table</caption>
              <thead><tr>{['Source', 'SS', 'df', 'MS', 'F'].map(label => <th key={label} scope="col" className="p-3">{label}</th>)}</tr></thead>
              <tbody>{[
                ['Between groups', result.ssBetween, result.dfBetween, result.msBetween, result.statistic],
                ['Within groups', result.ssWithin, result.dfWithin, result.msWithin, null],
                ['Total', result.ssTotal, result.n - 1, null, null],
              ].map(([label, ...values]) => <tr key={label} className="border-t border-border"><th scope="row" className="p-3">{label}</th>{values.map((value, index) => <td key={index} className="p-3 tabular-nums">{displayNumber(value)}</td>)}</tr>)}</tbody>
            </table>
          </div> : <div className="max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border"><table className="w-full text-left text-sm"><caption className="p-3 text-left font-semibold">Welch ANOVA results</caption><thead><tr><th scope="col" className="p-3">Statistic</th><th scope="col" className="p-3">Value</th></tr></thead><tbody>{[['F', result.statistic], ['Numerator degrees of freedom', result.dfBetween], ['Denominator degrees of freedom', result.dfWithin], ['p-value', result.pValue]].map(([label, value]) => <tr key={label} className="border-t border-border"><th scope="row" className="p-3">{label}</th><td className="p-3 tabular-nums">{displayNumber(value)}</td></tr>)}</tbody></table></div>}
          <p className="text-xs text-muted-foreground">Complete observations: {result.n}. Excluded rows: {result.skipped}. Groups: {result.groups.length}. {kruskal ? <>H₀: group distributions are equal. A median/location interpretation also requires similarly shaped distributions. {postHoc.available ? 'Dunn follow-up compares pooled mean ranks; its normal-tail p-values are approximate.' : 'The omnibus result alone does not identify which groups differ.'} </> : <>H₀: all population means are equal. H₁: at least one differs. </>}Assumptions are not tested: {result.assumptions.join(' ')} {result.kind === 'one-way-anova' && <>Negative omega-squared estimates are retained. Unrepresentable sums of squares appear as dashes. </>}Aggregate exports do not guarantee anonymity.</p>
        </div>
      ) : <p role="status" className="mt-4 text-sm text-muted-foreground">{result.reason}</p>}
    </section>
  );
}

export default function ResearchDataLab() {
  const { user } = useAuth();
  if (!user?.id) return <main className="eylo-page">Sign in to open your private research data lab.</main>;
  return <OwnedResearchDataLab key={user.id} user={user} />;
}

function OwnedResearchDataLab({ user }) {
  const inputRef = useRef(null);
  const loadGenerationRef = useRef(0);
  useEffect(() => () => { loadGenerationRef.current += 1; }, []);
  const [dataset, setDataset] = useState(null);
  const [datasetRevision, setDatasetRevision] = useState(0);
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
  const [testNullMean, setTestNullMean] = useState('');
  const [catalogError, setCatalogError] = useState('');
  const [catalogStatus, setCatalogStatus] = useState('');
  const [confirmCatalogClear, setConfirmCatalogClear] = useState(false);
  const catalogOwner = user?.id || '';
  const catalogEntries = getResearchCatalogEntriesForOwner(catalogSnapshot, catalogOwner);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogReady, setCatalogReady] = useState(false);
  const catalogOperation = useRef(null);
  const catalogAlive = useRef(true);
  const activeCatalogOperation = operation => catalogAlive.current && catalogOperation.current === operation;
  const beginCatalogOperation = () => {
    if (!catalogOwner || !catalogAlive.current || catalogOperation.current) return null;
    const operation = {};
    catalogOperation.current = operation;
    setCatalogLoading(true); setCatalogError(''); setCatalogStatus('');
    return operation;
  };
  const finishCatalogOperation = operation => {
    if (!activeCatalogOperation(operation)) return;
    catalogOperation.current = null;
    setCatalogLoading(false);
  };
  const refreshCatalog = async operation => {
    const rows = await base44.entities.ResearchDataset.list('-created_date', 100, catalogOwner);
    const entries = verifyResearchCatalogRows(rows);
    if (activeCatalogOperation(operation)) {
      setCatalogSnapshot({ owner: catalogOwner, entries });
      setCatalogReady(true);
    }
    return entries;
  };
  const reloadCatalog = async () => {
    const operation = beginCatalogOperation();
    if (!operation) return;
    setCatalogReady(false); setConfirmCatalogClear(false);
    try { await refreshCatalog(operation); }
    catch (cause) { if (activeCatalogOperation(operation)) setCatalogError(cause?.message || 'Catalog could not be loaded.'); }
    finally { finishCatalogOperation(operation); }
  };
  useEffect(() => {
    catalogAlive.current = true;
    void reloadCatalog();
    return () => { catalogAlive.current = false; catalogOperation.current = null; };
    // Owner-keyed workspace; mount and explicit reload own the catalog lifecycle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const zeroY = plot.top + chartScale.zero * plot.height;
  const displayedFigureTitle = figureLabels.title.trim() || defaultResearchFigureTitle(selectedChartColumn);
  const displayedFigureYAxis = figureLabels.yAxisLabel.trim() || selectedChartColumn;
  const exportFigure = () => {
    setFigureError('');
    try {
      const svg = buildResearchFigureSvg(selectedChartColumn, plottedRows, { title: displayedFigureTitle, yAxisLabel: displayedFigureYAxis });
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = 'research-figure.svg';
      document.body.append(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) { setFigureError(cause.message || 'Figure export failed.'); }
  };
  const barStep = plottedRows.length ? plot.width / plottedRows.length : plot.width;
  const barWidth = Math.max(2, Math.min(28, barStep * 0.7));

  // A new file is a new analysis context, even when its name or headers match.
  // Keep the user's disclosure threshold and shared confidence-level preference.
  const resetDatasetAnalysis = () => {
    setDatasetRevision(revision => revision + 1);
    setTestColumn('');
    setTestNullMean('');
    setComparisonColumns([]);
    setFigureLabels({ title: '', yAxisLabel: '' });
    setFigureError('');
  };

  const [entryRows, setEntryRows] = useState(() => Array.from({ length: 5 }, () => ['', '', '']));
  const [entryHeaders, setEntryHeaders] = useState(['Variable 1', 'Variable 2', 'Variable 3']);
  const analyzeEntry = () => {
    const quote = value => '"' + value.replaceAll('"', '""') + '"';
    const rows = entryRows.filter(row => row.some(value => value.trim()));
    if (!rows.length) { setError('Enter at least one observation.'); return; }
    const csv = [entryHeaders, ...rows].map(row => row.map(quote).join(',')).join('\n');
    const file = new File([csv], 'manual-entry.csv', { type: 'text/csv' });
    void loadFile({ target: { files: [file], value: '' } });
  };

  const loadFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const generation = ++loadGenerationRef.current;
    setError('');
    setLoading(true);
    // Keep the last successfully parsed dataset until the replacement is ready.
    try {
      if (!file.name.toLowerCase().endsWith('.csv')) throw new Error('Choose a .csv file.');
      if (file.size > DATA_LAB_LIMITS.bytes) throw new Error('The CSV exceeds the 5 MB limit.');
      const rawBytes = await file.arrayBuffer();
      if (generation !== loadGenerationRef.current) return;
      const result = parseResearchCsv(new TextDecoder('utf-8', { fatal: true }).decode(rawBytes));
      let digest = null;
      let fingerprintError = '';
      try {
        digest = await sha256ResearchFile(rawBytes);
        if (generation !== loadGenerationRef.current) return;
      } catch {
        if (generation !== loadGenerationRef.current) return;
        fingerprintError = 'File fingerprint unavailable in this browser. Data analysis remains local.';
      }
      if (generation !== loadGenerationRef.current) return;
      const firstNumeric = summarizeResearchData(result).find(item => item.type === 'numeric')?.column || '';
      setDataset(result);
      setFilename(file.name);
      setFileBytes(rawBytes.byteLength);
      setFileDigest(digest);
      setDigestError(fingerprintError);
      resetDatasetAnalysis();
      setChartColumn(firstNumeric);
    } catch (cause) {
      if (generation === loadGenerationRef.current) {
        setError(cause instanceof Error ? cause.message : 'The CSV could not be read. Check its format and UTF-8 encoding, then try again.');
      }
    } finally {
      if (generation === loadGenerationRef.current) setLoading(false);
      event.target.value = '';
    }
  };

  const clearData = () => {
    loadGenerationRef.current += 1;
    setLoading(false);
    setDataset(null);
    setEntryRows(Array.from({ length: 5 }, () => ['', '', '']));
    setEntryHeaders(['Variable 1', 'Variable 2', 'Variable 3']);
    setFilename('');
    setFileDigest(null);
    setFileBytes(0);
    setDigestError('');
    setChartColumn('');
    resetDatasetAnalysis();
    setError('');
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleExport = () => {
    downloadCsv(exportResearchDataSummaryCsv(summaries), 'research-data-summary.csv');
  };

  const exportComparison = () => {
    if (!comparison?.available) return;
    downloadCsv(exportResearchDataComparisonCsv(comparison), 'research-variable-comparison.csv');
  };

  const exportOneSampleTest = () => {
    if (!oneSampleTest.available) return;
    downloadCsv(exportOneSampleTTestCsv(oneSampleTest), 'research-one-sample-t-test.csv');
  };

  const exportQualityReport = () => {
    if (!quality) return;
    // Only aggregate counts and column names are included; never raw rows.
    const blob = new Blob([JSON.stringify({
      format: 'eylo-local-data-quality-v2',
      generated_at: new Date().toISOString(),
      file_name: filename,
      disclosure: {
        minimum_cell_size: minimumCellSize,
        count_masking: 'Positive counts or their complements below k are null; associated missing percentages are null.',
        flags_and_notes_omitted: minimumCellSize > 1,
        file_dimensions_and_column_names_unmasked: true,
        aggregate_only_output_guarantees_anonymity: false,
      },
      audit: prepareQualityAuditExport(quality, minimumCellSize),
      provenance: fileDigest && dataset
        ? buildResearchDataProvenance({
          fileName: filename, byteLength: fileBytes, sha256: fileDigest,
          rowCount: dataset.rows.length, columnCount: dataset.headers.length,
        }) : null,
    }, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement('a');
      link.href = url;
      link.download = 'research-data-quality.json';
      document.body.append(link);
      link.click();
      link.remove();
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  const saveToCatalog = async () => {
    if (!dataset || loading || !catalogReady) return;
    const operation = beginCatalogOperation();
    if (!operation) return;
    let entry;
    try {
      entry = normalizeResearchCatalogEntry({
        id: window.crypto.randomUUID(), fileName: filename, sha256: fileDigest,
        byteLength: fileBytes, rowCount: dataset.rows.length, columnCount: dataset.headers.length,
        addedAt: new Date().toISOString(),
      });
      const saved = await base44.entities.ResearchDataset.create(entry, catalogOwner);
      if (!activeCatalogOperation(operation)) return;
      const verified = verifyResearchCatalogSave(saved, entry);
      const refreshed = await refreshCatalog(operation);
      if (!activeCatalogOperation(operation)) return;
      verifyResearchCatalogRefresh(refreshed, verified);
      setCatalogStatus('Dataset metadata saved to your EYLO workspace.');
    } catch (cause) {
      if (!activeCatalogOperation(operation)) return;
      setCatalogReady(false);
      if (cause?.code === '23505' && entry?.sha256) {
        try {
          const refreshed = await refreshCatalog(operation);
          if (!activeCatalogOperation(operation)) return;
          if (refreshed.some(row => row.sha256 === entry.sha256)) {
            setCatalogStatus('This exact file fingerprint is already in your loaded catalog.');
            return;
          }
        } catch { /* Do not claim a duplicate without a matching record. */ }
        if (!activeCatalogOperation(operation)) return;
      }
      setCatalogReady(false);
      setCatalogError('Catalog save could not be confirmed. Reload the catalog and check saved entries before retrying.');
    } finally { finishCatalogOperation(operation); }
  };

  const deleteCatalogEntries = async ids => {
    if (!catalogReady || !ids.length) return;
    const operation = beginCatalogOperation();
    if (!operation) return;
    setConfirmCatalogClear(false);
    try {
      for (const id of ids) {
        if (!activeCatalogOperation(operation)) return;
        const receipt = await base44.entities.ResearchDataset.delete(id, catalogOwner);
        if (!activeCatalogOperation(operation)) return;
        verifyResearchCatalogDelete(receipt, id);
      }
      if (!activeCatalogOperation(operation)) return;
      await base44.entities.ResearchDataset.verifyDeletedResearchDatasets(ids, catalogOwner);
      if (!activeCatalogOperation(operation)) return;
      const refreshed = await refreshCatalog(operation);
      if (!activeCatalogOperation(operation)) return;
      if (refreshed.some(row => ids.includes(row.id))) throw new Error('Deleted entries still appear in the catalog.');
      setCatalogStatus(ids.length === 1 ? 'Selected metadata entry removed.' : 'Selected loaded metadata entries removed. Older entries may remain.');
    } catch {
      if (!activeCatalogOperation(operation)) return;
      setCatalogReady(false);
      setCatalogError('Catalog deletion could not be confirmed completely. Reload to review remaining entries before retrying.');
    } finally { finishCatalogOperation(operation); }
  };
  const deleteCatalogEntry = id => deleteCatalogEntries([id]);
  const deleteCatalog = () => deleteCatalogEntries(catalogEntries.map(entry => entry.id));

  const exportCatalog = () => {
    if (!catalogReady || catalogOperation.current) return;
    try {
      const blob = new Blob([exportResearchCatalogJson(catalogEntries)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'eylo-research-catalog.json';
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) { setCatalogError(cause.message || 'The catalog export could not be created.'); }
  };

  const comparisonExportControl = (
    <div>
      <button type="button" onClick={exportComparison} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary">
        <Download size={15} aria-hidden="true" /> Export comparison CSV
      </button>
      <p className="mt-2 text-xs text-muted-foreground">Small cells are suppressed using k={minimumCellSize}. Aggregate-only exports do not guarantee anonymity; assess the data and sharing context before distributing.</p>
    </div>
  );

  return (
    <main className="premium-data-lab mx-auto max-w-7xl space-y-8 px-4 py-6 pb-24 sm:px-8 sm:py-8" aria-labelledby="data-lab-title">
      <header className="mb-2 flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:p-8">
        <div>
          <div className="eylo-eyebrow mb-3 inline-flex items-center gap-2"><BarChart3 size={16} aria-hidden="true" /> Research tools · local analysis</div>
          <h1 id="data-lab-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Research Data Lab</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Explore a CSV with transparent, reproducible summaries. EYLO calculates only from the values in the file; it does not infer study conclusions.</p>
        </div>
        {dataset && (
          <button type="button" onClick={clearData} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary">
            <RotateCcw size={15} aria-hidden="true" /> Clear data
          </button>
        )}
      </header>

      <nav aria-label="Data Lab tools" className="flex flex-wrap gap-2">
        {[{ id: 'upload-title', label: 'Open CSV' }, { id: 'planning-tools', label: 'Study planning' }, { id: 'catalog-title', label: 'Data Catalog' }, ...(dataset ? [{ id: 'summary-title', label: 'Summary' }, { id: 'one-sample-test-title', label: 'Statistical tests' }, { id: 'chart-title', label: 'Charts' }, { id: 'preview-title', label: 'Data preview' }] : [])].map(item => <button key={item.id} type="button" onClick={() => document.getElementById(item.id)?.scrollIntoView({ block: 'center' })} className="min-h-11 rounded-xl border border-border bg-card px-4 text-sm font-semibold hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{item.label}</button>)}
      </nav>

      <section className="rounded-2xl border border-primary/15 bg-primary/5 p-5 shadow-sm sm:p-6" aria-label="Private file handling">
        <div className="flex items-start gap-3">
          <LockKeyhole size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <h2 className="font-semibold">Your CSV stays in this browser</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">The file is parsed locally and is not uploaded to EYLO or sent to an AI service. It is held in page memory only; clear it or leave the page to remove it.</p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="upload-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="upload-title" className="text-lg font-semibold">Open a dataset</h2>
            <p className="mt-1 text-sm text-muted-foreground">CSV with one header row; comma delimiters and quoted fields are supported.</p>
          </div>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground outline-offset-2 hover:opacity-90 focus-within:outline focus-within:outline-2 focus-within:outline-primary has-[:disabled]:cursor-wait has-[:disabled]:opacity-60">
            {loading ? <span className="h-4 w-4 animate-spin motion-reduce:animate-none rounded-full border-2 border-current border-r-transparent" aria-hidden="true" /> : <Upload size={16} aria-hidden="true" />}
            {loading ? 'Reading file…' : 'Choose CSV'}
            <input ref={inputRef} type="file" accept=".csv,text/csv" onChange={loadFile} disabled={loading} className="sr-only" aria-label="Choose CSV file" />
          </label>
        </div>
        <details className="mt-4 rounded-xl border border-border p-4">
          <summary className="cursor-pointer font-semibold">Enter data directly</summary>
          <p className="my-3 text-sm text-muted-foreground">Enter variable names and observations. Empty cells remain missing. Completely empty rows are ignored. Data stays in this browser.</p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead><tr>{entryHeaders.map((header, col) => <th key={col} className="border border-border p-1"><input aria-label={`Variable ${col + 1} name`} className="w-full min-w-28 bg-background p-2" value={header} onChange={event => setEntryHeaders(old => old.map((value, i) => i === col ? event.target.value : value))} /></th>)}</tr></thead>
              <tbody>{entryRows.map((row, index) => <tr key={index}>{row.map((cell, col) => <td key={col} className="border border-border p-1"><input aria-label={`Row ${index + 1}, variable ${col + 1}`} className="w-full min-w-28 bg-background p-2" value={cell} onChange={event => setEntryRows(old => old.map((values, i) => i === index ? values.map((value, j) => j === col ? event.target.value : value) : values))} /></td>)}</tr>)}</tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={entryRows.length >= Math.min(500, DATA_LAB_LIMITS.rows)} onClick={() => setEntryRows(old => [...old, entryHeaders.map(() => '')])} className="rounded-lg border border-border px-3 py-2">Add row</button>
            <button type="button" disabled={entryHeaders.length >= Math.min(20, DATA_LAB_LIMITS.columns)} onClick={() => { setEntryHeaders(old => [...old, 'Variable ' + (old.length + 1)]); setEntryRows(old => old.map(row => [...row, ''])); }} className="rounded-lg border border-border px-3 py-2">Add variable</button>
            <button type="button" disabled={loading} onClick={analyzeEntry} className="rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground">Analyze entered data</button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Analysis uses a local CSV representation of the table; no file upload is required.</p>
        </details>
        <p className="mt-3 text-xs text-muted-foreground">Limits: 5 MB, {numberFormat.format(DATA_LAB_LIMITS.rows)} rows, {DATA_LAB_LIMITS.columns} columns. No formulas are executed.</p>
        {error && <p role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}{dataset ? ' The previous dataset and its analysis settings remain loaded.' : ''}</p>}
        {loading && dataset && <p role="status" className="mt-3 text-sm text-muted-foreground">Reading a replacement file. The analysis below still belongs to the currently loaded CSV.</p>}
        {dataset && <p role="status" className="mt-4 flex min-w-0 flex-wrap items-center gap-2 break-all rounded-xl border border-border bg-background/40 p-3 text-sm text-foreground"><FileSpreadsheet size={16} className="text-primary" aria-hidden="true" />{filename} · {numberFormat.format(dataset.rows.length)} rows · {dataset.headers.length} columns</p>}
        {dataset && (
          <div className="mt-3 rounded-lg border border-border p-3 text-xs">
            <p className="font-semibold">Local file identity (SHA-256)</p>
            {fileDigest ? <code className="mt-1 block break-all font-mono">{fileDigest}</code>
              : <p role="status" className="mt-1 text-muted-foreground">{digestError || 'Calculating fingerprint…'}</p>}
            <p className="mt-2 text-muted-foreground">
              Fingerprint of the original CSV bytes, not the parsed rows. Use it to compare later file versions.
              It is not a scientific validation or a digital signature. Private, predictable datasets may be identifiable from their hash. Aggregate exports are not guaranteed to be anonymous.
              The optional fingerprint is included in the aggregate JSON report.
            </p>
            <button type="button" onClick={saveToCatalog} disabled={loading || catalogLoading || !catalogReady} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary">
              <Database size={15} aria-hidden="true" /> Save metadata to Data Catalog
            </button>
          </div>
        )}
      </section>

      {dataset && !loading && <details className="mb-5 rounded-2xl border border-border bg-card p-5">
        <summary className="cursor-pointer text-sm font-semibold">Study design &amp; statistical method guide</summary>
        <p className="mt-3 text-xs leading-5 text-muted-foreground">Choose a method from the research design, outcome scale and assumptions, not from the smallest p-value. These are starting points, not automated recommendations.</p>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            ['Two independent groups', 'Independent t-test for means under appropriate assumptions; Mann–Whitney for rank-based distribution comparisons.'],
            ['Paired measurements', 'Paired t-test for mean differences; Wilcoxon signed-rank when its assumptions are appropriate.'],
            ['Three or more independent groups', 'ANOVA or Welch ANOVA for means; Kruskal–Wallis for rank-based comparisons. Plan multiplicity-adjusted follow-ups.'],
            ['Continuous outcome and predictors', 'Linear regression; assess functional form, residuals, independence and influential observations.'],
            ['Binary outcome', 'Logistic regression; assess sample adequacy, separation and model specification.'],
            ['Planning a study', 'Define the primary outcome, meaningful effect, sampling design, power and missing-data strategy before analysis.'],
          ].map(([label, guidance]) => <div key={label} className="rounded-xl border border-border p-3"><dt className="text-sm font-semibold">{label}</dt><dd className="mt-1 text-xs leading-5 text-muted-foreground">{guidance}</dd></div>)}
        </dl>
        <p className="mt-4 text-xs text-muted-foreground">Clustered, repeated-measures, censored and complex survey data may require specialized models beyond these simple tests. Report effect estimates, uncertainty, exclusions and assumptions.</p>
      </details>}
      {dataset && !loading && oneSampleTest.available && <BiostatisticsReview key={JSON.stringify([datasetRevision, selectedTestColumn, testNullMean, minimumCellSize, confidenceLevel])} result={oneSampleTest} ownerId={catalogOwner} confidenceLevel={confidenceLevel} />}

      {dataset && !loading && fileDigest && <ResearchNotebookExport key={datasetRevision} sha256={fileDigest} byteLength={fileBytes} rowCount={dataset.rows.length} columnCount={dataset.headers.length} />}
      <div id="planning-tools" className="space-y-8" role="group" aria-label="Study planning and dataset discovery">
      <ResearchPowerPlanner />
      <ResearchAllocationPlanner />
      <ResearchClusterPlanner />
      <ResearchMultiplicity />
      <DatasetDiscovery />
      </div>
      <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="catalog-title">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="catalog-title" className="text-lg font-semibold">Data Catalog</h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">Opt in to save a dataset name, dimensions, file size, saved date and optional SHA-256 fingerprint to your private EYLO workspace. Metadata syncs across devices. CSV contents and column values remain in this browser session only; reselect the original file to analyze it again after leaving this page. Names and hashes can still be sensitive; catalog exports do not guarantee anonymity.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportCatalog} disabled={catalogLoading || !catalogReady || !catalogEntries.length} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50">
              <Download size={15} aria-hidden="true" /> Export catalog metadata
            </button>
            <button type="button" onClick={() => setConfirmCatalogClear(true)} disabled={catalogLoading || !catalogReady || !catalogEntries.length} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50">
              <Trash2 size={15} aria-hidden="true" /> Remove loaded entries
            </button>
          </div>
        </div>
        <button type="button" disabled={catalogLoading} onClick={() => void reloadCatalog()} className="mt-3 min-h-10 rounded-lg border border-border px-3 text-sm">Reload catalog</button>
        {dataset && !loading && fileDigest && <p className="mt-3 text-xs text-muted-foreground">Comparisons use the exact bytes of the currently loaded CSV. A matching hash and size supports file identity only, not correctness, authenticity, or reproducibility. No file rows are sent for comparison.</p>}
        {catalogEntries.length >= 100 && <p role="note" className="mt-3 text-xs text-muted-foreground">Showing up to 100 recent entries. Older metadata may exist. Export and removal cover only the loaded entries.</p>}
        {confirmCatalogClear && <div className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3" role="alertdialog" aria-labelledby="clear-catalog-title" aria-describedby="clear-catalog-description">
          <h3 id="clear-catalog-title" className="text-sm font-semibold">Remove the loaded catalog entries?</h3>
          <p id="clear-catalog-description" className="mt-1 text-sm text-muted-foreground">This removes {catalogEntries.length} loaded cloud metadata entries for this account. Older entries may remain. Source files and analysis data are unchanged.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setConfirmCatalogClear(false)} className="min-h-10 rounded-lg border border-border px-3 text-sm">Cancel</button>
            <button type="button" onClick={deleteCatalog} disabled={catalogLoading || !catalogReady} className="min-h-10 rounded-lg bg-destructive px-3 text-sm font-semibold text-destructive-foreground">Confirm removal</button>
          </div>
        </div>}
        {catalogError && <p role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{catalogError}</p>}
        {catalogStatus && <p role="status" className="mt-3 text-sm text-muted-foreground">{catalogStatus}</p>}
        {catalogLoading ? <p role="status" className="mt-4 text-sm text-muted-foreground">Loading your cloud catalog…</p> : !catalogReady ? <p className="mt-3 text-sm">Reload the catalog before making changes or exporting metadata.</p> : catalogEntries.length ? (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {catalogEntries.map((entry) => (
              <li key={entry.id} className="min-w-0 rounded-xl border border-border bg-background/40 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="break-words text-sm font-semibold">{entry.fileName}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{numberFormat.format(entry.rowCount)} rows · {entry.columnCount} columns · {numberFormat.format(entry.byteLength)} bytes</p>
                    <p className="mt-1 text-xs text-muted-foreground">Saved {new Date(entry.addedAt).toLocaleString()}</p>
                    {entry.sha256 && <code className="mt-2 block break-all text-[11px] text-muted-foreground">SHA-256 · {entry.sha256}</code>}
                    {!entry.sha256 && <p className="mt-2 text-[11px] text-muted-foreground">File fingerprint unavailable when saved.</p>}
                    {dataset && !loading && fileDigest && (() => {
                      const comparison = compareResearchCatalogFingerprint(entry, { sha256: fileDigest, byteLength: fileBytes });
                      const labels = { match: 'Current file: SHA-256 and size match', different: 'Current file: different SHA-256', inconsistent: 'Current file: inconsistent fingerprint metadata', unavailable: 'Current file: comparison unavailable' };
                      return <p className="mt-2 text-xs font-medium">{labels[comparison]}</p>;
                    })()}
                  </div>
                  <button type="button" onClick={() => deleteCatalogEntry(entry.id)} disabled={catalogLoading || !catalogReady} aria-label={`Remove ${entry.fileName} from catalog`} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-border px-2 text-xs hover:bg-secondary">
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
        <React.Fragment key={datasetRevision}>
          <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="summary-title">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="summary-title" className="text-lg font-semibold">Column summary</h2>
                <p className="mt-1 text-sm text-muted-foreground">Blank cells count as missing. Variance and SD use n−1; quartiles use type 7. Adjusted skewness needs n≥3 and unbiased excess kurtosis n≥4; both are undefined for constant data.</p>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Mean interval level
                  <select value={confidenceLevel} onChange={(event) => setConfidenceLevel(Number(event.target.value))} className="min-h-10 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary" aria-label="Mean interval confidence level">
                    {DATA_LAB_CONFIDENCE_LEVELS.map((level) => <option key={level} value={level}>{Math.round(level * 100)}%</option>)}
                  </select>
                </label>
                <button type="button" onClick={handleExport} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary">
                  <Download size={15} aria-hidden="true" /> Export summary CSV
                </button>
              </div>
            </div>
            <p role="note" className="mt-3 text-xs leading-5 text-muted-foreground">Numeric summaries below k={minimumCellSize} are masked in this table and export. The Student’s t interval estimates a population mean under independent, representative sampling and a roughly normal sampling distribution; these assumptions are not tested here. An interval is not a significance or causal claim. An aggregate-only export is not guaranteed to be anonymous.</p>
            <div className="mt-4 max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border">
              <table className="w-full min-w-[1680px] border-collapse text-left text-sm tabular-nums">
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
                  <p className="mt-1 text-sm text-muted-foreground">Descriptive, local-only review. No missing values are imputed and identical rows are not automatically deleted. This on-device table shows exact counts.</p>
                </div>
                <button type="button" onClick={exportQualityReport}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary">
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
              <div className="mt-4 max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border">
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
              <p className="mt-3 text-xs text-muted-foreground">{quality.disclaimer} The JSON export includes column names and aggregates but no raw dataset rows. At k={minimumCellSize}, positive counts and their complements below k are masked, along with associated missing percentages. Flags and notes are omitted when k is greater than 1. File dimensions, names and fingerprints can still be sensitive; this is not anonymization.</p>
            </section>
          )}

          <section className="rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="one-sample-test-title">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 id="one-sample-test-title" className="text-lg font-semibold">One-sample mean test</h2>
                <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Compare one numeric sample mean with a specified null value using a two-sided Student’s t test. Enter the null mean for this dataset before interpreting or exporting the result.</p>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Numeric column
                  <select aria-label="One-sample test numeric column" value={selectedTestColumn} onChange={(event) => setTestColumn(event.target.value)} disabled={!numericColumns.length} className="min-h-10 min-w-40 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
                    {numericColumns.map((column) => <option key={column} value={column}>{column}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Null mean (H₀)
                  <input aria-label="Null mean" type="number" step="any" value={testNullMean} onChange={(event) => setTestNullMean(event.target.value)} className="min-h-10 w-36 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary" />
                </label>
                <button type="button" disabled={!oneSampleTest.available} onClick={exportOneSampleTest} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary">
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
          <LogisticRegression dataset={dataset} numericColumns={numericColumns} minimumCellSize={minimumCellSize} confidenceLevel={confidenceLevel} datasetFingerprint={fileDigest} />
          <CommonEffectMetaAnalysis dataset={dataset} numericColumns={numericColumns} minimumCellSize={minimumCellSize} confidenceLevel={confidenceLevel} />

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
                        className="min-h-10 min-w-40 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        {comparableColumns.filter((column) => column === selectedComparisonColumns[index] || column !== selectedComparisonColumns[1 - index]).map((column) => (
                          <option key={column} value={column}>{column} ({summaryByColumn.get(column)?.type})</option>
                        ))}
                      </select>
                    </label>
                  ))}
                  <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                    Minimum cell size (k)
                    <select aria-label="Minimum disclosure cell size" value={minimumCellSize} onChange={(event) => setMinimumCellSize(Number(event.target.value))} className="min-h-10 min-w-40 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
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
                <div className="max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border">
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
                    <select aria-label="Numeric column" value={selectedChartColumn} onChange={(event) => { setChartColumn(event.target.value); setFigureLabels({ title: '', yAxisLabel: '' }); setFigureError(''); }} className="min-h-10 min-w-40 rounded-lg border border-border bg-background px-3 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary">
                      {numericColumns.map((column) => <option key={column} value={column}>{column}</option>)}
                    </select>
                  </label>
                )}
              </div>
              {selectedChartColumn ? (
                <div className="mt-4">
                  <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">Figure title<input aria-label="Figure title" maxLength={200} value={figureLabels.title} placeholder={displayedFigureTitle} onChange={event => setFigureLabels(previous => ({ ...previous, title: event.target.value }))} className="block w-full rounded-lg border border-border bg-background p-2" /></label><label className="text-sm">Y-axis label or units<input aria-label="Y-axis label or units" maxLength={200} value={figureLabels.yAxisLabel} placeholder={displayedFigureYAxis} onChange={event => setFigureLabels(previous => ({ ...previous, yAxisLabel: event.target.value }))} className="block w-full rounded-lg border border-border bg-background p-2" /></label></div>
                  <p className="mt-2 text-xs text-muted-foreground">Labels change the figure only; EYLO does not convert or verify dataset units. Export includes only the displayed numeric rows (maximum 80). Bars are equally spaced observations, not a continuous row-number scale; missing rows are omitted.</p>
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
                    <text x={plot.left + (plot.width / 2)} y="267" textAnchor="middle" fontSize="11" fill="currentColor">Observed row (file order)</text>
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
        </React.Fragment>
      )}
    </main>
  );
}
