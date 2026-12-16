import { useState } from 'react';
import { planResearchAllocatedZPower } from '@/lib/research-data-power.mjs';
import { parseResearchAttritionPercent } from '@/lib/research-data-recruitment.mjs';
import { planAllocatedRecruitment } from '@/lib/research-allocated-recruitment.mjs';

export default function ResearchAllocationPlanner() {
  const [values, setValues] = useState({ effect: '0.5', alpha: '0.05', targetPower: '0.8', allocationA: '1', allocationB: '2', attritionA: '0', attritionB: '0' });
  const [confirmed, setConfirmed] = useState(false);
  const number = value => value.trim() ? Number(value) : NaN;
  const power = confirmed ? planResearchAllocatedZPower({
    effect: number(values.effect), alpha: number(values.alpha), targetPower: number(values.targetPower),
    allocationA: number(values.allocationA), allocationB: number(values.allocationB),
  }) : null;
  let recruitment = null;
  let error = '';
  if (power?.available) {
    try {
      recruitment = planAllocatedRecruitment({
        nA: power.nA, nB: power.nB, allocationA: power.allocationA, allocationB: power.allocationB,
        attritionA: parseResearchAttritionPercent(values.attritionA), attritionB: parseResearchAttritionPercent(values.attritionB),
      });
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Invalid recruitment assumptions.';
    }
  }
  const fields = [
    { key: 'effect', label: 'Standardized effect (difference / SD)', min: 0, max: 10, step: 'any' },
    { key: 'alpha', label: 'Alpha (probability)', min: .001, max: .2, step: 'any' },
    { key: 'targetPower', label: 'Target power (probability)', min: .5, max: .999, step: 'any' },
    { key: 'allocationA', label: 'Allocation units: group A', min: 1, max: 20, step: 1 },
    { key: 'allocationB', label: 'Allocation units: group B', min: 1, max: 20, step: 1 },
    { key: 'attritionA', label: 'Anticipated attrition: A (%)', min: 0, max: 95, step: .01 },
    { key: 'attritionB', label: 'Anticipated attrition: B (%)', min: 0, max: 95, step: .01 },
  ];
  return <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6" aria-labelledby="allocation-planner-title">
    <h2 id="allocation-planner-title" className="text-lg font-semibold">Two-group allocation and recruitment</h2>
    <p className="text-sm leading-6 text-muted-foreground">Prospective two-sided z-test for independent observations with a known common population SD. Choose an exact integer allocation ratio and a scientifically justified effect. This is not a t-test, an estimated effect, or a recommendation to choose an unequal ratio.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {fields.map(({ key, label, min, max, step }) => <label key={key} className="text-sm font-medium">{label}<input type="number" step={step} min={min} max={max} value={values[key]} onChange={event => { setValues(previous => ({ ...previous, [key]: event.target.value })); setConfirmed(false); }} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-2" /></label>)}
    </div>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />I confirm the model, planned allocation, effect and attrition assumptions are appropriate.</label>
    {power?.available ? <div className="space-y-3" role="status">
      <p className="text-sm font-semibold">Analyzable group A: {power.nA.toLocaleString()} · Group B: {power.nB.toLocaleString()} · Total: {power.total.toLocaleString()}</p>
      <p className="text-sm">Achieved power: {(power.achievedPower * 100).toFixed(4)}%. {power.previousBlockPower === null ? 'Minimum supported allocation block.' : 'Power at the previous complete block: ' + (power.previousBlockPower * 100).toFixed(4) + '%.'}</p>
      <p className="text-xs text-muted-foreground">{power.assumptions}</p>
      {error && <p role="alert" className="text-sm">{error}</p>}
      {recruitment && <div className="space-y-2 rounded-lg border border-border p-3">
        <h3 className="font-semibold">Recruitment targets at the same allocation ratio</h3>
        <p className="text-sm">Group A: {recruitment.recruitedA.toLocaleString()} · Group B: {recruitment.recruitedB.toLocaleString()} · Total: {recruitment.totalRecruitment.toLocaleString()}</p>
        <p className="text-xs text-muted-foreground">Expected retained: A {recruitment.expectedRetainedA.toFixed(2)}, B {recruitment.expectedRetainedB.toFixed(2)}. {recruitment.assumptions} Displayed power refers to the planned analyzable counts, not a random post-attrition sample.</p>
        <button type="button" className="min-h-10 rounded-lg border border-border px-3 text-sm" onClick={() => {
          const url = URL.createObjectURL(new Blob([JSON.stringify({ power, recruitment, rawDataIncluded: false }, null, 2)], { type: 'application/json' }));
          const link = document.createElement('a'); link.href = url; link.download = 'research-allocation-plan.json'; document.body.append(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }}>Export allocation plan</button>
      </div>}
    </div> : <p role="status" className="text-sm text-muted-foreground">{power?.reason || 'Confirm the assumptions to calculate the allocation plan.'}</p>}
  </section>;
}
