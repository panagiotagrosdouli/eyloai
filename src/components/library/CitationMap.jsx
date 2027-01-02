import { useEffect, useMemo, useRef, useState } from 'react';
import { citationMapLayout, MAP_LINKS } from '@/lib/citation-map.mjs';

const COLOR = { references: 'hsl(var(--primary))', cited_by: '#c2410c', related: '#64748b' };

/** Shape and colour both carry the type, so neither is needed alone. */
function Mark({ link, x, y, active = false }) {
  const style = { fill: COLOR[link], stroke: active ? 'hsl(var(--foreground))' : 'hsl(var(--background))', strokeWidth: active ? 3 : 1.5 };
  if (link === 'cited_by') return <rect x={x - 7} y={y - 7} width="14" height="14" rx="2" {...style} />;
  if (link === 'related') return <path d={`M${x} ${y - 9}L${x + 9} ${y}L${x} ${y + 9}L${x - 9} ${y}Z`} {...style} />;
  return <circle cx={x} cy={y} r="8" {...style} />;
}

export default function CitationMap({ paper, seedId, lists, copy, numberLocale, renderPaper }) {
  const frame = useRef(null);
  const [width, setWidth] = useState(0);
  const [chosen, setChosen] = useState('');
  useEffect(() => {
    const element = frame.current;
    const observer = new ResizeObserver(() => setWidth(Math.floor(element.clientWidth)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const layout = useMemo(() => citationMapLayout({ seed: { id: seedId, year: Number(paper.year) || null, citations: lists.cited_by?.total || 0 }, lists, width }), [lists, paper, seedId, width]);
  const active = layout.nodes.find(node => node.paper.id === chosen);
  const leftOut = layout.undated + (layout.hidden || 0);
  const choose = id => setChosen(current => current === id ? '' : id);
  return <div className="mt-3">
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-foreground">
      {layout.seed && <li className="inline-flex items-center gap-1.5"><svg width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="6" style={{ fill: 'hsl(var(--background))', stroke: 'hsl(var(--foreground))', strokeWidth: 3 }} /></svg>{copy.thisPaper}</li>}
      {MAP_LINKS.map(link => <li key={link} className="inline-flex items-center gap-1.5"><svg width="20" height="20" aria-hidden="true"><Mark link={link} x={10} y={10} /></svg>{copy[link]}</li>)}
    </ul>
    <div ref={frame} className="mt-2 w-full">
      {width > 0 && (layout.nodes.length ? <svg width={width} height="400" role="group" aria-label={copy.mapLabel(paper.title)} className="block">
        {layout.countTicks.map(tick => <g key={tick.value} aria-hidden="true"><line x1={layout.bounds.left} x2={layout.bounds.right} y1={tick.y} y2={tick.y} style={{ stroke: 'hsl(var(--border))' }} /><text x={layout.bounds.left - 6} y={tick.y + 4} textAnchor="end" fontSize="11" style={{ fill: 'hsl(var(--muted-foreground))' }}>{new Intl.NumberFormat(numberLocale, { notation: 'compact' }).format(tick.value)}</text></g>)}
        {layout.yearTicks.map(tick => <text key={tick.value} x={tick.x} y={layout.bounds.bottom + 14} textAnchor="middle" fontSize="11" aria-hidden="true" style={{ fill: 'hsl(var(--muted-foreground))' }}>{tick.value}</text>)}
        <text x={layout.bounds.right} y={396} textAnchor="end" fontSize="11" fontWeight="600" aria-hidden="true" style={{ fill: 'hsl(var(--foreground))' }}>{copy.yearAxis}</text>
        <text x={2} y={11} fontSize="11" fontWeight="600" aria-hidden="true" style={{ fill: 'hsl(var(--foreground))' }}>{copy.countAxis}</text>
        {layout.seed && layout.nodes.map(node => <line key={node.paper.id} x1={layout.seed.x} y1={layout.seed.y} x2={node.x} y2={node.y} aria-hidden="true" strokeDasharray={node.link === 'related' ? '3 4' : undefined}
          style={{ stroke: COLOR[node.link], strokeOpacity: active && active.paper.id !== node.paper.id ? 0.08 : active ? 0.9 : 0.25, strokeWidth: active?.paper.id === node.paper.id ? 2 : 1 }} />)}
        {layout.nodes.map(node => <g key={node.paper.id} role="button" tabIndex={0} aria-pressed={chosen === node.paper.id} aria-label={`${node.paper.title}, ${node.paper.year}, ${copy[node.link]}`}
          onClick={() => choose(node.paper.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(node.paper.id); } }}
          style={{ outline: 'none' }} className="cursor-pointer [&:focus-visible>.ring]:opacity-100">
          <title>{node.paper.title}</title>
          <circle cx={node.x} cy={node.y} r="12" fill="transparent" />
          <circle className="ring opacity-0" cx={node.x} cy={node.y} r="12" fill="none" style={{ stroke: 'hsl(var(--foreground))', strokeWidth: 2 }} />
          <Mark link={node.link} x={node.x} y={node.y} active={chosen === node.paper.id} />
        </g>)}
        {layout.seed && <circle cx={layout.seed.x} cy={layout.seed.y} r="9" aria-hidden="true" style={{ fill: 'hsl(var(--background))', stroke: 'hsl(var(--foreground))', strokeWidth: 4 }} />}
      </svg> : <p className="text-sm text-muted-foreground">{copy.emptyMap}</p>)}
    </div>
    {layout.nodes.length > 0 && <div aria-live="polite" className="min-h-16 border-t border-border">{active ? <ul>{renderPaper(active.paper)}</ul> : <p className="py-4 text-sm text-muted-foreground">{copy.choose}</p>}</div>}
    <p className="mt-2 text-xs text-muted-foreground">{copy.mapNote}{leftOut > 0 ? ` ${copy.leftOut(leftOut)}` : ''}{!layout.seed && layout.nodes.length > 0 ? ` ${copy.seedNoYear}` : ''}</p>
  </div>;
}
