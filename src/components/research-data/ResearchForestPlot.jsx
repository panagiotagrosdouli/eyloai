import { useMemo, useState } from 'react';
import { forestPlotGeometry } from '@/lib/research-forest-plot.mjs';

export default function ResearchForestPlot({ dataset, effectColumn, seColumn, result }) {
  const [approved, setApproved] = useState(null);
  const confirmed = approved?.dataset === dataset && approved?.effectColumn === effectColumn && approved?.seColumn === seColumn && approved?.result === result;
  const plot = useMemo(() => {
    if (!confirmed || !result.available) return null;
    const effectIndex = dataset.headers.indexOf(effectColumn), seIndex = dataset.headers.indexOf(seColumn);
    if (effectIndex < 0 || seIndex < 0) return null;
    return forestPlotGeometry(dataset.rows.map(row => ({ effect: Number(row[effectIndex]), se: Number(row[seIndex]) })), result, { confirmed });
  }, [dataset, effectColumn, seColumn, result, confirmed]);
  const fmt = value => new Intl.NumberFormat(undefined, { maximumSignificantDigits: 6 }).format(value);
  return <section className="space-y-3 rounded-xl border border-border p-3" aria-labelledby="meta-forest-title">
    <h3 id="meta-forest-title" className="font-semibold">Forest plot</h3>
    <p className="text-xs text-muted-foreground">Local study-level display (up to 100 studies). Study labels use input row order, not identifiers. Individual estimates may still be sensitive; they are not included in the aggregate report. Equal-sized markers are not study weights.</p>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={event => setApproved(event.target.checked ? { dataset, effectColumn, seColumn, result } : null)} />Show individual study estimates and intervals on this device.</label>
    {plot?.available ? <>
      <div className="overflow-auto">
        <svg role="img" aria-label="Forest plot of individual and pooled normal confidence intervals; numeric values are in the table below." viewBox={`0 0 640 ${plot.points.length * 28 + 48}`} className="min-w-[480px] w-full">
          {plot.points.map((row, i) => {
            const x = n => 120 + 470 * n;
            const y = 18 + i * 28;
            const pooled = i === plot.points.length - 1;
            return <g key={row.label} className="text-foreground">
              <text x="8" y={y + 4} fontSize="12" fill="currentColor">{row.label}</text>
              {pooled ? <polygon points={`${x(row.xLower)},${y} ${x(row.x)},${y - 7} ${x(row.xUpper)},${y} ${x(row.x)},${y + 7}`} fill="currentColor" /> : <><line x1={x(row.xLower)} x2={x(row.xUpper)} y1={y} y2={y} stroke="currentColor" /><rect x={x(row.x) - 3} y={y - 3} width="6" height="6" fill="currentColor" /></>}
            </g>;
          })}
          <line x1="120" x2="590" y1={plot.points.length * 28} y2={plot.points.length * 28} stroke="currentColor" />
          <text x="120" y={plot.points.length * 28 + 17} fontSize="11" fill="currentColor">{fmt(plot.min)}</text>
          <text x="590" y={plot.points.length * 28 + 17} fontSize="11" textAnchor="end" fill="currentColor">{fmt(plot.max)}</text>
        </svg>
      </div>
      <div className="max-h-80 overflow-auto"><table className="w-full text-left text-xs"><caption className="text-left">{Math.round(plot.confidenceLevel * 100)}% normal intervals, on the input effect scale</caption><thead><tr>{['Study', 'Estimate', 'Lower', 'Upper'].map(label => <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead><tbody>{plot.points.map(row => <tr key={row.label} className="border-t border-border"><th scope="row" className="p-2">{row.label}</th><td className="p-2">{fmt(row.effect)}</td><td className="p-2">{fmt(row.lower)}</td><td className="p-2">{fmt(row.upper)}</td></tr>)}</tbody></table></div>
    </> : plot && <p role="status" className="text-xs">{plot.reason}</p>}
  </section>;
}
