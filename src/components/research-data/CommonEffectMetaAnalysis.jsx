import { useMemo, useState } from 'react';
import studentTQuantile from '@stdlib/stats-base-dists-t-quantile';
import ResearchForestPlot from './ResearchForestPlot.jsx';
import ResearchFunnelPlot from './ResearchFunnelPlot.jsx';
import { researchCommonEffectMetaAnalysis, researchMetaAnalysisSensitivity, researchModifiedHartungKnapp, researchMetaAnalysisPredictionInterval, metaAnalysisInputTemplateCsv } from '@/lib/research-data-meta-analysis.mjs';

export default function CommonEffectMetaAnalysis({ dataset, numericColumns, minimumCellSize, confidenceLevel }) {
  const [study, setStudy] = useState('');
  const [effect, setEffect] = useState('');
  const [se, setSe] = useState('');
  const [model, setModel] = useState('common');
  const [confirmedContext, setConfirmedContext] = useState(null);
  const confirmed = Boolean(dataset && confirmedContext?.dataset === dataset && confirmedContext?.study === study && confirmedContext?.effect === effect && confirmedContext?.se === se && confirmedContext?.model === model && confirmedContext?.minimumCellSize === minimumCellSize && confirmedContext?.confidenceLevel === confidenceLevel);
  const result = useMemo(() => researchCommonEffectMetaAnalysis(dataset, study, effect, se, { minimumCellSize, confidenceLevel, confirmed, model }), [dataset, study, effect, se, minimumCellSize, confidenceLevel, confirmed, model]);
  const [hkContext, setHkContext] = useState(null);
  const showHk = Boolean(result.available && model !== 'common' && hkContext === result);
  const hk = useMemo(() => showHk ? researchModifiedHartungKnapp(dataset, study, effect, se, { minimumCellSize, confidenceLevel, confirmed, model }, studentTQuantile) : null, [showHk, dataset, study, effect, se, minimumCellSize, confidenceLevel, confirmed, model]);
  const [predictionContext, setPredictionContext] = useState(null);
  const showPrediction = Boolean(result.available && model !== 'common' && predictionContext === result);
  const prediction = useMemo(() => showPrediction ? researchMetaAnalysisPredictionInterval(dataset, study, effect, se, { minimumCellSize, confidenceLevel, confirmed, model }, studentTQuantile) : null, [showPrediction, dataset, study, effect, se, minimumCellSize, confidenceLevel, confirmed, model]);
  const [sensitivityContext, setSensitivityContext] = useState(null);
  const showSensitivity = Boolean(sensitivityContext && sensitivityContext.dataset === dataset && sensitivityContext.study === study && sensitivityContext.effect === effect && sensitivityContext.se === se && sensitivityContext.model === model && sensitivityContext.minimumCellSize === minimumCellSize && sensitivityContext.confidenceLevel === confidenceLevel && confirmed);
  const sensitivity = useMemo(() => showSensitivity ? researchMetaAnalysisSensitivity(dataset, study, effect, se, { minimumCellSize, confidenceLevel, confirmed, model }) : null, [showSensitivity, dataset, study, effect, se, minimumCellSize, confidenceLevel, confirmed, model]);
  const fmt = value => new Intl.NumberFormat(undefined, { maximumSignificantDigits: 6 }).format(value);
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="meta-analysis-title">
      <h2 id="meta-analysis-title" className="text-lg font-semibold">Study-level meta-analysis</h2>
      <p className="text-sm text-muted-foreground">Use a study-level CSV with one independent effect estimate and its standard error per study, on the same scale (for example log odds ratios, not raw odds ratios). All rows must be valid.</p>
      <div className="space-y-2 rounded-lg border border-border p-3">
        <p className="text-sm font-medium">Prepare results from a literature review</p>
        <p className="text-xs leading-5 text-muted-foreground">Use the extracted evidence matrix as a reference. Manually establish unique study identities, choose comparable outcomes and a common effect scale, and enter an independently checked effect estimate and positive standard error for each included study. Preserve its source location. Publication records and narrative result text are not analysis-ready study estimates.</p>
        <button type="button" className="min-h-10 rounded-lg border border-border px-3 text-sm" onClick={() => {
          const url = URL.createObjectURL(new Blob([metaAnalysisInputTemplateCsv()], { type: 'text/csv;charset=utf-8' }));
          const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'eylo-study-level-meta-analysis-template.csv'; document.body.append(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }}>Download empty study-level CSV template</button>
        <p className="text-xs text-muted-foreground">Fill the template locally and upload it in Research Data Lab. The source-location column is for your records and is not included in the pooled calculation. EYLO does not verify study independence or convert reported values automatically.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Study identifier', value: study, setter: setStudy, columns: dataset?.headers || [] },
          { label: 'Effect estimate', value: effect, setter: setEffect, columns: numericColumns },
          { label: 'Standard error', value: se, setter: setSe, columns: numericColumns },
        ].map(({ label, value, setter, columns }) => <label key={label} className="text-sm font-medium">{label}
          <select value={columns.includes(value) ? value : ''} onChange={event => { setter(event.target.value); setConfirmedContext(null); setSensitivityContext(null); }} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-2">
            <option value="">Choose column</option>
            {columns.map(column => <option key={column} value={column}>{column}</option>)}
          </select>
        </label>)}
      </div>
      <label className="block max-w-lg text-sm font-medium">Synthesis model
        <select value={model} onChange={event => { setModel(event.target.value); setConfirmedContext(null); }} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-2">
          <option value="common">Common effect (inverse variance)</option>
          <option value="random-dl">Random effects (DerSimonian–Laird, normal CI)</option>
          <option value="random-pm">Random effects (Paule–Mandel, normal CI)</option>
        </select>
      </label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event => { setConfirmedContext(event.target.checked ? { dataset, study, effect, se, model, minimumCellSize, confidenceLevel } : null); setSensitivityContext(null); }} />I confirm that rows represent independent studies, estimates use the same scale and the selected synthesis model is scientifically appropriate.</label>
      {result.available ? <>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[['Studies', result.studies], ['Pooled effect', result.effect], ['Standard error', result.standardError], ['Cochran Q', result.q], ['Degrees of freedom', result.df], ['I² (%)', result.iSquared], ...(result.tauSquared === null ? [] : [['Between-study variance τ²', result.tauSquared]])].map(([label, value]) => <div key={label} className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-semibold">{fmt(value)}</dd></div>)}
        </dl>
        <p className="text-sm font-medium">{result.method}</p>
        <p className="text-sm">{Math.round(confidenceLevel * 100)}% normal confidence interval: {fmt(result.lower)} to {fmt(result.upper)} (input effect scale).</p>
        <p className="text-xs leading-5 text-muted-foreground">{result.limitation}</p>
        {model !== 'common' && <section className="space-y-2 rounded-lg border border-border p-3" aria-labelledby="meta-hk-title">
          <h3 id="meta-hk-title" className="font-semibold">Modified Hartung–Knapp interval (optional)</h3>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={showHk} onChange={event => setHkContext(event.target.checked ? result : null)} />Calculate a supplementary t-based confidence interval.</label>
          {hk && (hk.available ? <div role="status" className="space-y-1 text-sm">
            <p>{Math.round(hk.confidenceLevel * 100)}% modified Hartung–Knapp interval: {fmt(hk.lower)} to {fmt(hk.upper)} (input effect scale).</p>
            <p>Adjusted standard error: {fmt(hk.standardError)} · Variance multiplier: {fmt(hk.adjustedFactor)} · Degrees of freedom: {hk.df}.</p>
            <p className="text-xs leading-5 text-muted-foreground">{hk.limitation} The forest plot continues to show the primary normal confidence interval.</p>
          </div> : <p role="status" className="text-sm text-muted-foreground">{hk.reason}</p>)}
        </section>}
        {model !== 'common' && <section className="space-y-2 rounded-lg border border-border p-3" aria-labelledby="meta-prediction-title">
          <h3 id="meta-prediction-title" className="font-semibold">Prediction interval (optional)</h3>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={showPrediction} onChange={event => setPredictionContext(event.target.checked ? result : null)} />Calculate an approximate range for the underlying effect in a similar study.</label>
          {prediction && (prediction.available ? <div role="status" className="space-y-1 text-sm">
            <p>{Math.round(prediction.confidenceLevel * 100)}% prediction interval: {fmt(prediction.lower)} to {fmt(prediction.upper)} (input effect scale).</p>
            <p>Prediction scale: {fmt(prediction.predictionScale)} · Degrees of freedom: {prediction.df}.</p>
            <p className="text-xs leading-5 text-muted-foreground">{prediction.limitation}</p>
          </div> : <p role="status" className="text-sm text-muted-foreground">{prediction.reason}</p>)}
        </section>}
        <ResearchForestPlot dataset={dataset} effectColumn={effect} seColumn={se} result={result} />
        <ResearchFunnelPlot dataset={dataset} studyColumn={study} effectColumn={effect} seColumn={se} result={result} minimumCellSize={minimumCellSize} confidenceLevel={confidenceLevel} model={model} />
        <section className="space-y-2 rounded-lg border border-border p-3" aria-labelledby="meta-sensitivity-title">
          <h3 id="meta-sensitivity-title" className="font-semibold">Leave-one-study-out sensitivity</h3>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={showSensitivity} onChange={event => setSensitivityContext(event.target.checked ? { dataset, study, effect, se, model, minimumCellSize, confidenceLevel } : null)} />Calculate sensitivity locally. I understand aggregate results may reveal individual-study information.</label>
          {sensitivity && (sensitivity.available ? <div role="status" className="space-y-1 text-sm">
            <p>{sensitivity.analyses} reduced analyses; pooled effect range: {fmt(sensitivity.minimumEffect)} to {fmt(sensitivity.maximumEffect)}.</p>
            <p>Largest absolute change from full synthesis: {fmt(sensitivity.maxAbsoluteShift)}.</p>
            <p className="text-xs text-muted-foreground">{sensitivity.limitation} These values are not included in the aggregate export.</p>
          </div> : <p role="status" className="text-sm text-muted-foreground">{sensitivity.reason}</p>)}
        </section>
        <button type="button" className="min-h-10 rounded-lg border border-border px-3 text-sm" onClick={() => {
          const url = URL.createObjectURL(new Blob([JSON.stringify({ ...result, ...(hk?.available ? { supplementaryModifiedHartungKnapp: hk } : {}), ...(prediction?.available ? { supplementaryPredictionInterval: prediction } : {}), rawDataIncluded: false }, null, 2)], { type: 'application/json' }));
          const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'research-meta-analysis.json'; document.body.append(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }}>Export aggregate report</button>
      </> : <p role="status" className="text-sm text-muted-foreground">{result.reason}</p>}
    </section>
  );
}
