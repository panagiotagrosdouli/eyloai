import { useState } from 'react';
import { adjustResearchPValues, parseResearchPValues, MULTIPLICITY_METHODS } from '@/lib/research-data-multiplicity.mjs';

export default function ResearchMultiplicity() {
  const [values, setValues] = useState('');
  const [method, setMethod] = useState('holm');
  const [alpha, setAlpha] = useState('0.05');
  const [confirmed, setConfirmed] = useState(false);
  let result = null;
  let error = '';
  if (confirmed) {
    try { result = adjustResearchPValues({ pValues: parseResearchPValues(values), method, alpha: alpha.trim() ? Number(alpha) : NaN }); }
    catch (cause) { error = cause instanceof Error ? cause.message : 'Invalid input.'; }
  }
  const input = 'mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm';
  return <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="multiplicity-title">
    <h2 id="multiplicity-title" className="text-lg font-semibold">Multiple testing adjustment</h2>
    <p className="text-sm text-muted-foreground">Enter the complete prespecified family of valid p-values, one per line. This local calculator does not select tests, infer missing results or compute post-hoc pairwise tests. A small adjusted p-value is not an effect size or proof of scientific importance.</p>
    <label className="block text-sm font-medium">P-values<textarea rows={5} maxLength={30000} className={input} value={values} onChange={event => { setValues(event.target.value); setConfirmed(false); }} /></label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-medium">Adjustment method<select className={input} value={method} onChange={event => { setMethod(event.target.value); setConfirmed(false); }}>{Object.entries(MULTIPLICITY_METHODS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className="text-sm font-medium">Alpha<input type="number" step="any" className={input} value={alpha} onChange={event => { setAlpha(event.target.value); setConfirmed(false); }} /></label>
    </div>
    <p className="text-xs text-muted-foreground">{method === 'fdr-bh' ? 'Standard BH controls the false discovery rate under independence or appropriate positive dependence.' : method === 'fdr-by' ? 'BY controls FDR for valid p-values under arbitrary dependence, at the cost of greater conservatism.' : 'This method controls the family-wise error rate for valid p-values without requiring independence.'}</p>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />I confirm that these p-values represent the complete intended test family and the selected error-rate assumptions are appropriate.</label>
    {error && <p role="alert" className="text-sm">{error}</p>}
    {result && <div className="space-y-3">
      <p role="status" className="text-sm">{result.familySize} tests; {result.rows.filter(row => row.reject).length} rejected at alpha {result.alpha} ({result.errorRate}).</p>
      <div className="max-h-96 overflow-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Adjusted p-values in original input order</caption><thead><tr>{['Test','Raw p','Adjusted p','Decision'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead><tbody>{result.rows.map(row => <tr key={row.index} className="border-t border-border"><th scope="row" className="p-2">{row.index}</th><td className="p-2">{row.rawP.toPrecision(6)}</td><td className="p-2">{row.adjustedP.toPrecision(6)}</td><td className="p-2">{row.reject ? 'Reject' : 'Do not reject'}</td></tr>)}</tbody></table></div>
      <p className="text-xs text-muted-foreground">Decisions use unrounded adjusted values. {result.assumptions} No rejection does not establish equivalence.</p>
      <button type="button" className="min-h-10 rounded-lg border border-border px-3 text-sm" onClick={() => {
        if (!window.confirm('Download the report containing your entered p-values?')) return;
        const url = URL.createObjectURL(new Blob([JSON.stringify({ ...result, inputSource: 'user-entered p-values; not independently verified' }, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = url; link.download = 'research-multiple-testing.json'; document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>Export adjustment report</button>
    </div>}
  </section>;
}
