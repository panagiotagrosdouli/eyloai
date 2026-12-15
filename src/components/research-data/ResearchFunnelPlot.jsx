import { useMemo, useState } from 'react';
import { funnelPlotGeometry } from '@/lib/research-funnel-plot.mjs';

export default function ResearchFunnelPlot({ dataset, effectColumn, seColumn, result }) {
  const [approved, setApproved] = useState(null);
  const confirmed = approved?.dataset === dataset && approved?.effectColumn === effectColumn && approved?.seColumn === seColumn && approved?.result === result;
  const plot = useMemo(() => {
    if (!confirmed || !result.available) return null;
    const effectIndex = dataset.headers.indexOf(effectColumn), seIndex = dataset.headers.indexOf(seColumn);
    if (effectIndex < 0 || seIndex < 0) return null;
    return funnelPlotGeometry(dataset.rows.map(row => ({ effect: Number(row[effectIndex]), se: Number(row[seIndex]) })), result, { confirmed });
  }, [dataset, effectColumn, seColumn, result, confirmed]);
  const fmt = value => new Intl.NumberFormat(undefined, { maximumSignificantDigits: 6 }).format(value);
  const x = value => 82 + 500 * value;
  const y = value => 24 + 230 * value;
  return <section className="space-y-3 rounded-xl border border-border p-3" aria-labelledby="meta-funnel-title">
    <h3 id="meta-funnel-title" className="font-semibold">Funnel plot (exploratory)</h3>
    <p className="text-xs text-muted-foreground">Effect estimates versus standard errors, with more precise studies at the top. Dashed limits are the selected pooled estimate ± 1.96 standard errors of each study, not pooled confidence or prediction intervals. Heterogeneity, chance and study design can also cause asymmetry. This is not a test for publication bias.</p>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event => setApproved(event.target.checked ? { dataset, effectColumn, seColumn, result } : null)} />Show individual estimates and standard errors on this device (up to 100 studies).</label>
    {plot?.available ? <>
      {plot.points.length < 10 && <p role="status" className="text-xs text-muted-foreground">Few studies: visual asymmetry is especially difficult to interpret.</p>}
      <div className="overflow-auto"><svg role="img" aria-label="Exploratory funnel plot with effect estimates on the horizontal axis and increasing standard error down the vertical axis." viewBox="0 0 640 310" className="min-w-[420px] w-full">
        <g stroke="currentColor" fill="none">
          <line x1={x(0)} y1={y(0)} x2={x(0)} y2={y(1)} />
          <line x1={x(0)} y1={y(1)} x2={x(1)} y2={y(1)} />
          <line x1={x(plot.centerX)} y1={y(0)} x2={x(plot.centerX)} y2={y(1)} strokeOpacity=".6" />
          <line x1={x(plot.centerX)} y1={y(0)} x2={x(plot.lowerX)} y2={y(1)} strokeDasharray="5 4" />
          <line x1={x(plot.centerX)} y1={y(0)} x2={x(plot.upperX)} y2={y(1)} strokeDasharray="5 4" />
        </g>
        {plot.points.map(row => <circle key={row.label} cx={x(row.x)} cy={y(row.y)} r="4" fill="currentColor"><title>{row.label}: effect {fmt(row.effect)}, SE {fmt(row.se)}</title></circle>)}
        <g fill="currentColor" fontSize="11">
          <text x="74" y={y(0)+4} textAnchor="end">0</text>
          <text x="74" y={y(1)+4} textAnchor="end">{fmt(plot.maxSe)}</text>
          <text transform="translate(16 139) rotate(-90)" textAnchor="middle">Standard error</text>
          <text x={x(0)} y="272">{fmt(plot.min)}</text><text x={x(1)} y="272" textAnchor="end">{fmt(plot.max)}</text>
          <text x="332" y="296" textAnchor="middle">Effect estimate (input scale)</text>
        </g>
      </svg></div>
      <p className="text-xs">Center: {fmt(plot.center)} · Selected synthesis model: {result.method}. Study labels follow input order; identifiers are not displayed. Study-level values are not included in the aggregate report.</p>
      <div className="max-h-80 overflow-auto"><table className="w-full text-left text-xs"><caption className="text-left">Funnel plot study values</caption><thead><tr>{['Study', 'Estimate', 'Standard error'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead><tbody>{plot.points.map(row => <tr key={row.label} className="border-t border-border"><th scope="row" className="p-2">{row.label}</th><td className="p-2">{fmt(row.effect)}</td><td className="p-2">{fmt(row.se)}</td></tr>)}</tbody></table></div>
    </> : plot && <p role="status" className="text-xs">{plot.reason}</p>}
  </section>;
}
