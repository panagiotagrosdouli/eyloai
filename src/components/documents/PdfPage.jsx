import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { renderPage } from '@/lib/pdf-document';
import { fill } from '@/lib/pdf-copy.mjs';

/** One rendered page, with the chosen quotation marked on it. */
export default function PdfPage({ document: item, page, quote, onPage, copy, follow = false }) {
  const frame = useRef(null);
  const canvas = useRef(null);
  const [width, setWidth] = useState(0);
  const [layout, setLayout] = useState(null);
  const total = item.pages.length;

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!width) return undefined;
    const controller = new AbortController();
    setLayout(null);
    renderPage(item.pdf, page, canvas.current, { width, quote, signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setLayout(result); })
      .catch(() => { /* A newer page replaced this one. */ });
    return () => controller.abort();
  }, [item, page, quote, width]);

  useEffect(() => {
    if (follow && layout?.boxes.length) frame.current?.querySelector('[data-quote-mark]')?.scrollIntoView({ block: 'center' });
  }, [follow, layout]);

  const arrow = 'grid h-11 w-11 place-items-center rounded-lg border border-border hover:bg-secondary disabled:opacity-40';
  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-center justify-center gap-3 text-sm">
        <button type="button" className={arrow} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={copy.previous}><ChevronLeft size={18} aria-hidden="true" /></button>
        <label className="flex items-center gap-2">{copy.page}
          <input type="number" min={1} max={total} value={page} onChange={event => { const next = Number(event.target.value); if (Number.isInteger(next) && next >= 1 && next <= total) onPage(next); }}
            className="h-11 w-20 rounded-lg border border-border bg-background px-2 text-center tabular-nums text-foreground" />
          {copy.of} {total}
        </label>
        <button type="button" className={arrow} disabled={page >= total} onClick={() => onPage(page + 1)} aria-label={copy.next}><ChevronRight size={18} aria-hidden="true" /></button>
      </div>
      <div ref={frame} className="relative overflow-hidden rounded-xl border border-border bg-white shadow-sm" style={{ minHeight: 320 }}>
        <canvas ref={canvas} role="img" aria-label={fill(copy.pageImage, { n: page, name: item.title })} className="block w-full" />
        {layout?.boxes.map((box, index) => <span key={index} data-quote-mark aria-hidden="true" className="pointer-events-none absolute rounded-sm bg-amber-300/50 mix-blend-multiply" style={box} />)}
      </div>
    </div>
  );
}
