import { useState } from 'react';
import { planResearchClusterZPower } from '@/lib/research-cluster-power.mjs';
import { planClusterIccSensitivity } from '@/lib/research-cluster-sensitivity.mjs';
import { parseResearchAttritionPercent } from '@/lib/research-data-recruitment.mjs';

export default function ResearchClusterPlanner() {
  const [values, setValues] = useState({ effect: '', clusterSize: '', icc: '', alpha: '0.05', targetPower: '0.8', clusterAttrition: '0' });
  const [iccText, setIccText] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const numeric = value => value.trim() ? Number(value) : NaN;
  let result = null, sensitivity = null, error = '';
  if (confirmed) {
    try {
      const settings = { effect: numeric(values.effect), clusterSize: numeric(values.clusterSize), icc: numeric(values.icc), alpha: numeric(values.alpha), targetPower: numeric(values.targetPower), clusterAttritionBasisPoints: parseResearchAttritionPercent(values.clusterAttrition) };
      result = planResearchClusterZPower(settings);
      if (result.available === true && iccText.trim()) sensitivity = planClusterIccSensitivity({ ...settings, iccText });
    } catch (cause) { error = cause instanceof Error ? cause.message : 'Invalid planning assumptions.'; }
  }
  const fields = [
    ['effect', 'Individual standardized effect', 0, 10, 'any'],
    ['clusterSize', 'Participants per cluster', 2, 1000, 1],
    ['icc', 'Intraclass correlation (ICC)', 0, 1, 'any'],
    ['alpha', 'Alpha', .001, .2, 'any'],
    ['targetPower', 'Target power', .5, .999, 'any'],
    ['clusterAttrition', 'Anticipated whole-cluster loss (%)', 0, 95, .01],
  ];
  const percent = value => (value * 100).toFixed(4) + '%';
  return <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="cluster-power-title">
    <h2 id="cluster-power-title" className="text-lg font-semibold">Parallel cluster-randomized power planning</h2>
    <p className="text-sm text-muted-foreground">Two arms, equal-size clusters, known common marginal variance and exchangeable within-cluster correlation. Supply a scientifically justified effect and ICC; EYLO does not estimate them. Optional whole-cluster loss inflation targets expected retention only and does not model participant dropout within clusters.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map(([key,label,min,max,step]) => <label key={key} className="text-sm font-medium">{label}<input type="number" min={min} max={max} step={step} value={values[key]} onChange={event => { setValues(previous => ({ ...previous, [key]: event.target.value })); setConfirmed(false); }} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-2" /></label>)}
    </div>
    <label className="block text-sm font-medium">Optional ICC sensitivity (2–10 distinct values, one per line)<textarea rows={3} maxLength={500} value={iccText} onChange={event => { setIccText(event.target.value); setConfirmed(false); }} className="mt-1 w-full rounded-lg border border-border bg-background p-2" /></label>
    <p className="text-xs text-muted-foreground">Only ICC varies across scenarios; all other assumptions remain fixed. Leave blank to omit the table.</p>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />I confirm the design, prespecified effect, ICC and whole-cluster loss assumptions are appropriate.</label>
    {error && <p role="alert" className="text-sm">{error}</p>}
    {result?.available === true ? <div className="space-y-3" role="status">
      <p className="font-semibold">{result.clustersPerArm.toLocaleString()} clusters per arm · {result.totalClusters.toLocaleString()} total clusters · {result.totalParticipants.toLocaleString()} analyzable participants</p>
      <p className="text-sm">Recruit {result.recruitedClustersPerArm.toLocaleString()} clusters per arm · {result.totalParticipantsToRecruit.toLocaleString()} participants in total. Expected retained clusters per arm: {result.expectedRetainedClustersPerArm.toFixed(4)}.</p>
      <p className="text-sm">Design effect: {result.designEffect.toPrecision(6)} · Conditional achieved power: {percent(result.achievedPower)}. {result.previousClusterPower === null ? 'Minimum supported cluster count.' : 'Power at one fewer cluster per arm: ' + percent(result.previousClusterPower) + '.'}</p>
      <p className="text-xs text-muted-foreground">{result.assumptions}</p>
      {sensitivity && <div className="overflow-auto"><table className="w-full text-left text-xs"><caption className="sr-only">Sensitivity to researcher-specified ICC</caption><thead><tr>{['ICC','Design effect','Analyzable clusters / arm','Recruit clusters / arm','Total participants to recruit','Conditional power'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead><tbody>{sensitivity.map(row => <tr key={row.icc} className="border-t border-border"><th scope="row" className="p-2">{row.icc}</th>{row.available === true ? <><td className="p-2">{row.designEffect.toPrecision(6)}</td><td className="p-2">{row.clustersPerArm.toLocaleString()}</td><td className="p-2">{row.recruitedClustersPerArm.toLocaleString()}</td><td className="p-2">{row.totalParticipantsToRecruit.toLocaleString()}</td><td className="p-2">{percent(row.achievedPower)}</td></> : <td colSpan={5} className="p-2">{row.reason}</td>}</tr>)}</tbody></table></div>}
      <button type="button" disabled={Boolean(error)} className="min-h-10 rounded-lg border border-border px-3 text-sm disabled:opacity-50" onClick={() => {
        if (error) return;
        const url = URL.createObjectURL(new Blob([JSON.stringify({ plan: result, iccSensitivity: sensitivity, rawDataIncluded: false }, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = url; link.download = 'research-cluster-power.json'; document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>Export cluster power plan</button>
    </div> : <p role="status" className="text-sm text-muted-foreground">{result?.available === false ? result.reason : 'Enter and confirm the planning assumptions.'}</p>}
  </section>;
}
