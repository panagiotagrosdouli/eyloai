import { useState } from 'react';
import { planResearchPairedZPower, planPairedCorrelationSensitivity } from '@/lib/research-paired-power.mjs';
import { parseResearchAttritionPercent } from '@/lib/research-data-recruitment.mjs';

export default function ResearchPairedPlanner() {
  const [values, setValues] = useState({ effect: '', correlation: '', alpha: '0.05', targetPower: '0.8', attrition: '0' });
  const [correlationText, setCorrelationText] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const numeric = value => value.trim() ? Number(value) : NaN;
  let result = null, sensitivity = null, error = '';
  if (confirmed) {
    try {
      const settings = { effect: numeric(values.effect), correlation: numeric(values.correlation), alpha: numeric(values.alpha), targetPower: numeric(values.targetPower), attritionBasisPoints: parseResearchAttritionPercent(values.attrition) };
      result = planResearchPairedZPower(settings);
      if (result.available === true && correlationText.trim()) sensitivity = planPairedCorrelationSensitivity({ ...settings, correlationText });
    } catch (cause) { error = cause instanceof Error ? cause.message : 'Invalid planning assumptions.'; }
  }
  const fields = [
    ['effect', 'Mean difference / common marginal SD', 0, 10, 'any'],
    ['correlation', 'Within-participant correlation', -1, 1, 'any'],
    ['alpha', 'Alpha', .001, .2, 'any'],
    ['targetPower', 'Target power', .5, .999, 'any'],
    ['attrition', 'Anticipated loss of complete pairs (%)', 0, 95, .01],
  ];
  const percent = value => (value * 100).toFixed(4) + '%';
  return <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="paired-power-title">
    <h2 id="paired-power-title" className="text-lg font-semibold">Paired measurements: prospective power</h2>
    <p className="text-sm text-muted-foreground">For two measurements per participant, with known equal marginal SD and known correlation. Supply a scientifically justified effect on the marginal SD scale, not a standardized difference-score effect. This is not a paired t-test or a multi-occasion model.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map(([key,label,min,max,step]) => <label key={key} className="text-sm font-medium">{label}<input type="number" min={min} max={max} step={step} value={values[key]} onChange={event => { setValues(previous => ({ ...previous, [key]: event.target.value })); setConfirmed(false); }} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-2" /></label>)}
    </div>
    <label className="block text-sm font-medium">Optional correlation sensitivity (2–10 distinct values, one per line)<textarea rows={3} maxLength={500} value={correlationText} onChange={event => { setCorrelationText(event.target.value); setConfirmed(false); }} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
    <p className="text-xs text-muted-foreground">Only correlation changes across scenarios. Use values strictly between -1 and 1; leave blank to omit the table.</p>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />I confirm the model, prespecified effect, correlation and complete-pair attrition assumptions are appropriate.</label>
    {error && <p role="alert" className="text-sm">{error}</p>}
    {result?.available === true ? <div className="space-y-3" role="status">
      <p className="font-semibold">{result.completePairs.toLocaleString()} complete participant pairs · {result.recruitedParticipants.toLocaleString()} participants to recruit</p>
      <p className="text-sm">Achieved power: {percent(result.achievedPower)} · Expected complete pairs: {result.expectedCompletePairs.toFixed(2)}. {result.previousPairPower === null ? 'Minimum supported pair count.' : 'Power at one fewer complete pair: ' + percent(result.previousPairPower) + '.'}</p>
      <p className="text-xs text-muted-foreground">{result.assumptions}</p>
      {sensitivity && <div className="overflow-auto"><table className="w-full text-left text-xs"><caption className="sr-only">Sensitivity to researcher-specified correlation</caption><thead><tr>{['Correlation','Complete pairs','Recruitment','Power'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead><tbody>{sensitivity.map(row => <tr key={row.correlation} className="border-t border-border"><th scope="row" className="p-2">{row.correlation}</th>{row.available === true ? <><td className="p-2">{row.completePairs.toLocaleString()}</td><td className="p-2">{row.recruitedParticipants.toLocaleString()}</td><td className="p-2">{percent(row.achievedPower)}</td></> : <td colSpan={3} className="p-2">{row.reason}</td>}</tr>)}</tbody></table></div>}
      <button type="button" disabled={Boolean(error)} className="min-h-10 rounded-lg border border-border px-3 text-sm disabled:opacity-50" onClick={() => {
        if (error) return;
        const url = URL.createObjectURL(new Blob([JSON.stringify({ plan: result, correlationSensitivity: sensitivity, rawDataIncluded: false }, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = url; link.download = 'research-paired-power.json'; document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>Export paired power plan</button>
    </div> : <p role="status" className="text-sm text-muted-foreground">{result?.available === false ? result.reason : 'Enter and confirm the planning assumptions.'}</p>}
  </section>;
}
