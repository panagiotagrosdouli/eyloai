import { useState } from 'react';
import { planResearchZPower } from '@/lib/research-data-power.mjs';

export default function ResearchPowerPlanner() {
  const [design, setDesign] = useState('two-independent');
  const [effect, setEffect] = useState('0.5');
  const [alpha, setAlpha] = useState('0.05');
  const [target, setTarget] = useState('0.8');
  const [confirmed, setConfirmed] = useState(false);
  const number = value => value.trim() ? Number(value) : NaN;
  const result = confirmed ? planResearchZPower({ design, effect: number(effect), alpha: number(alpha), targetPower: number(target) }) : null;
  const percent = value => (value * 100).toFixed(4) + '%';
  return <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="research-power-title">
    <h2 id="research-power-title" className="text-lg font-semibold">Prospective power and sample size</h2>
    <p className="text-sm leading-6 text-muted-foreground">Plan before collecting data. This two-sided normal z-test calculator requires a known population standard deviation (common across two independent groups), independent observations and a prespecified meaningful effect. It does not estimate power from your uploaded dataset or substitute for a t-test design.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-sm font-medium">Study design
        <select value={design} onChange={event => { setDesign(event.target.value); setConfirmed(false); }} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-2">
          <option value="two-independent">Two independent groups (equal size)</option>
          <option value="one-sample">One sample</option>
        </select>
      </label>
      {[
        { label: 'Standardized effect (difference / SD)', value: effect, change: setEffect, min: 0, max: 10 },
        { label: 'Alpha (probability)', value: alpha, change: setAlpha, min: 0.001, max: 0.2 },
        { label: 'Target power (probability)', value: target, change: setTarget, min: 0.5, max: 0.999 },
      ].map(({ label, value, change, min, max }) => <label key={label} className="text-sm font-medium">{label}<input type="number" step="any" min={min} max={max} value={value} onChange={event => { change(event.target.value); setConfirmed(false); }} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-2" /></label>)}
    </div>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />I confirm that the known-variance z-test assumptions and prespecified effect are appropriate for this planned study.</label>
    {result?.available ? <div className="space-y-3" role="status">
      <dl className="grid gap-3 sm:grid-cols-3">
        {[['Sample per group', result.perGroup.toLocaleString()], ['Total analyzable observations', result.total.toLocaleString()], ['Achieved power', percent(result.achievedPower)]].map(([label, value]) => <div key={label} className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
      </dl>
      <p className="text-xs text-muted-foreground">{result.previousPower === null ? 'Minimum supported sample floor: two per group.' : 'Power at one fewer observation per group: ' + percent(result.previousPower) + '.'} No dropout adjustment is included.</p>
      <p className="text-xs leading-5 text-muted-foreground">{result.assumptions}</p>
      <button type="button" className="min-h-10 rounded-lg border border-border px-3 text-sm" onClick={() => {
        const url = URL.createObjectURL(new Blob([JSON.stringify({ ...result, rawDataIncluded: false }, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = url; link.download = 'research-power-plan.json'; document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>Export power planning report</button>
    </div> : <p role="status" className="text-sm text-muted-foreground">{result?.reason || 'Confirm the assumptions to calculate the sample size.'}</p>}
  </section>;
}
