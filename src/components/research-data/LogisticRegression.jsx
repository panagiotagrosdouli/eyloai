import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { researchLogisticRegression, exportResearchLogisticReport } from '@/lib/research-data-logistic.mjs';

const BUTTON = 'inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50';
const LEVELS = [{ label: '90%', value: 0.9 }, { label: '95%', value: 0.95 }, { label: '99%', value: 0.99 }];

function display(value) {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 }).format(value);
}

export default function LogisticRegression({ dataset, numericColumns, minimumCellSize, confidenceLevel, datasetFingerprint }) {
  const [outcomeState, setOutcome] = useState('');
  const [predictorState, setPredictors] = useState([]);
  const [level, setLevel] = useState(confidenceLevel);
  const outcome = numericColumns.includes(outcomeState) ? outcomeState : '';
  const predictors = predictorState.filter(column => numericColumns.includes(column) && column !== outcome);
  const result = useMemo(() => outcome && predictors.length
    ? researchLogisticRegression(dataset, outcome, predictors, { minimumCellSize, confidenceLevel: level })
    : null, [dataset, outcome, predictors.join('\u0000'), minimumCellSize, level]);

  function downloadReport() {
    if (!result?.available) return;
    const url = URL.createObjectURL(new Blob([exportResearchLogisticReport(result, { datasetFingerprint })], { type: 'application/json;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'research-logistic-regression-report.json';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="logistic-regression-title">
      <header>
        <h2 id="logistic-regression-title" className="text-lg font-semibold">Binary logistic regression</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">Model a numeric 0/1 outcome with one or more numeric predictors. Code 1 is the event. Fits use unpenalized maximum likelihood; separation and sparse-event checks fail closed.</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">Binary outcome
          <select aria-label="Logistic regression outcome" value={outcome} onChange={event => setOutcome(event.target.value)} disabled={!numericColumns.length} className="mt-1.5 min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm">
            <option value="">Choose a numeric 0/1 column</option>
            {numericColumns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Wald interval
          <select aria-label="Logistic regression confidence level" value={level} onChange={event => setLevel(Number(event.target.value))} className="mt-1.5 min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm">
            {LEVELS.map(level => <option key={level.value} value={level.value}>{level.label}</option>)}
          </select>
        </label>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Predictors</legend>
        <div className="flex flex-wrap gap-2">
          {numericColumns.filter(column => column !== outcome).map(column => (
            <label key={column} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm">
              <input type="checkbox" checked={predictors.includes(column)} onChange={event => setPredictors(current => event.target.checked ? [...new Set([...current, column])] : current.filter(item => item !== column))} />
              {column}
            </label>
          ))}
          {!numericColumns.length && <p className="text-sm text-muted-foreground">Open a CSV to choose numeric columns.</p>}
        </div>
      </fieldset>
      {!result ? <p role="status" className="rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground">Choose a numeric 0/1 outcome and at least one predictor.</p> : result.available ? (
        <div className="space-y-4">
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Complete cases', `${result.n} · ${result.events} events / ${result.nonEvents} non-events`],
              ['Likelihood-ratio test', `χ²(${result.degreesOfFreedom})=${display(result.likelihoodRatio)} · p=${display(result.likelihoodRatioPValue)}`],
              ['McFadden pseudo-R²', display(result.mcfaddenPseudoRSquared)],
              ['AIC', display(result.aic)],
              ['Brier score, in-sample', display(result.brierScore)],
              ['Events per predictor', display(result.eventsPerPredictor)],
            ].map(([label, value]) => <div key={label} className="rounded-lg bg-secondary/40 p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-sm font-medium">{value}</dd></div>)}
          </dl>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[42rem] text-left text-sm">
              <caption className="sr-only">Logistic regression coefficients, odds ratios and confidence intervals</caption>
              <thead className="bg-secondary/50"><tr>{['Term', 'Log-odds', 'SE', 'z', 'Unadjusted p', 'Odds ratio', `${Math.round(confidenceLevel * 100)}% OR interval`].map(label => <th key={label} scope="col" className="px-3 py-2 font-semibold">{label}</th>)}</tr></thead>
              <tbody>{result.coefficients.map(item => <tr key={item.label} className="border-t border-border"><th scope="row" className="px-3 py-2 font-medium">{item.label}</th><td className="px-3 py-2">{display(item.estimate)}</td><td className="px-3 py-2">{display(item.standardError)}</td><td className="px-3 py-2">{display(item.zStatistic)}</td><td className="px-3 py-2">{display(item.pValue)}</td><td className="px-3 py-2">{display(item.oddsRatio)}</td><td className="px-3 py-2">[{display(item.oddsRatioInterval.lower)}, {display(item.oddsRatioInterval.upper)}]</td></tr>)}</tbody>
            </table>
          </div>
          <section aria-labelledby="logistic-diagnostics-title" className="space-y-2">
            <h3 id="logistic-diagnostics-title" className="font-semibold">Assumption and fit diagnostics</h3>
            <ul className="grid gap-2 sm:grid-cols-2">
              {[
                ['Convergence', result.diagnostics.convergence.passed ? `Converged in ${result.iterations} iterations.` : 'Did not converge.'],
                ['Outcome balance', `${result.events} event and ${result.nonEvents} non-event rows; ${result.diagnostics.eventBalance.passed ? 'at least 10 of each.' : 'fewer than 10 in one or both classes.'}`],
                ['Events per predictor', `${display(result.eventsPerPredictor)}; 10 is a screening heuristic, not a universal adequacy rule.`],
                ['Separation screen', result.diagnostics.separation.note],
                ['Linearity in logit', result.diagnostics.linearityInLogit.reason],
                ['Independence', result.diagnostics.independence.reason],
                ['Calibration', result.diagnostics.calibration.reason],
              ].map(([label, text]) => <li key={label} className="rounded-lg bg-secondary/40 p-3"><span className="block text-xs font-semibold">{label}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{text}</span></li>)}
            </ul>
          </section>
          {result.skipped > 0 && <p className="text-xs text-muted-foreground">{result.skipped} rows with missing values, invalid numeric values or non-binary outcomes were excluded (complete-case analysis).</p>}
          <button type="button" className={BUTTON} onClick={downloadReport}><Download size={15} aria-hidden="true" /> Export reproducible JSON report</button>
          <div className="space-y-1 text-xs leading-5 text-muted-foreground"><p>{result.assumptions.join(' ')}</p><p>Wald intervals and p-values and likelihood-ratio inference are asymptotic. Coefficient p-values are unadjusted. This fit does not measure out-of-sample predictive performance or establish causation. Aggregate output and file fingerprints are not guaranteed anonymous.</p></div>
        </div>
      ) : <p role="status" className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">{result.reason}</p>}
    </section>
  );
}
