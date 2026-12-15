import { useMemo, useState } from 'react';
import { researchFunnelPlot } from '@/lib/research-data-meta-analysis.mjs';

export default function ResearchFunnelPlot({ dataset, studyColumn, effectColumn, seColumn, result, minimumCellSize, confidenceLevel, model }) {
  const [approved, setApproved] = useState(null);
  const confirmed = Boolean(approved && approved.dataset === dataset && approved.studyColumn === studyColumn && approved.effectColumn === effectColumn && approved.seColumn === seColumn && approved.result === result && result?.available);
  const plot = useMemo(() => confirmed ? researchFunnelPlot(dataset, studyColumn, effectColumn, seColumn, { confirmed: true, showStudyLevel: true, showReferenceLimits: true, minimumCellSize, confidenceLevel, model }) : null, [confirmed, dataset, studyColumn, effectColumn, seColumn, minimumCellSize, confidenceLevel, model]);
  const fmt = value => new Intl.NumberFormat(undefined, { maximumSignificantDigits: 6 }).format(value);
  return <section className="space-y-3 rounded-xl border border-border p-3" aria-labelledby="meta-funnel-title">
    <h3 id="meta-funnel-title" className="font-semibold">Exploratory funnel plot</h3>
    <p className="text-xs text-muted-foreground">Effect estimate on the horizontal axis; standard error increases downward. The central line marks the selected pooled estimate. Dashed limits are the estimate ± 1.96 times each study standard error (nominal 95% normal reference only). These are not pooled confidence or prediction intervals, and do not account for between-study heterogeneity. Individual estimates are not included in the aggregate report.</p>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event => setApproved(event.target.checked ? { dataset, studyColumn, effectColumn, seColumn, result } : null)} />Show sensitive study-level values locally.</label>
    {plot?.available ? <>
      <div className="overflow-auto"><svg role="img" aria-label="Exploratory funnel scatter plot. Numeric values appear in the table below." viewBox="0 0 640 300" className="min-w-[420px] w-full text-foreground">
        <line x1="84" x2="84" y1="20" y2="245" stroke="currentColor"/>
        <line x1="84" x2="605" y1="245" y2="245" stroke="currentColor"/>
        <line x1={84 + 521 * plot.referenceX} x2={84 + 521 * plot.referenceX} y1="20" y2="245" stroke="currentColor" strokeOpacity=".7"/>
        {plot.referenceLimits && <>
          <line x1={84 + 521 * plot.referenceX} x2={84 + 521 * plot.referenceLimits.lowerX} y1="20" y2="245" stroke="currentColor" strokeDasharray="5 5"/>
          <line x1={84 + 521 * plot.referenceX} x2={84 + 521 * plot.referenceLimits.upperX} y1="20" y2="245" stroke="currentColor" strokeDasharray="5 5"/>
        </>}
        {plot.points.map(point => <circle key={point.label} cx={84 + 521 * point.x} cy={20 + 225 * point.y} r="3" fill="currentColor"/>)}
        <text x="74" y="24" textAnchor="end" fontSize="11" fill="currentColor">0</text>
        <text x="74" y="245" textAnchor="end" fontSize="11" fill="currentColor">{fmt(plot.maximumSe)}</text>
        <text x="84" y="262" fontSize="11" fill="currentColor">{fmt(plot.minimumEffect)}</text>
        <text x="605" y="262" textAnchor="end" fontSize="11" fill="currentColor">{fmt(plot.maximumEffect)}</text>
        <text x="345" y="284" textAnchor="middle" fontSize="12" fill="currentColor">Effect estimate</text>
        <text x="16" y="133" transform="rotate(-90 16 133)" textAnchor="middle" fontSize="12" fill="currentColor">Standard error</text>
      </svg></div>
      <p className="text-xs">Pooled reference: {fmt(plot.referenceEffect)}</p>
      <p className="text-xs leading-5 text-muted-foreground">{plot.limitation}</p>
      <div className="max-h-64 overflow-auto"><table className="w-full text-left text-xs"><caption className="text-left">Local study estimates and standard errors</caption><thead><tr>{['Study', 'Effect', 'SE'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead><tbody>{plot.points.map(point => <tr key={point.label} className="border-t border-border"><th scope="row" className="p-2">{point.label}</th><td className="p-2">{fmt(point.effect)}</td><td className="p-2">{fmt(point.se)}</td></tr>)}</tbody></table></div>
    </> : plot && <p role="status" className="text-xs text-muted-foreground">{plot.reason}</p>}
  </section>;
}
