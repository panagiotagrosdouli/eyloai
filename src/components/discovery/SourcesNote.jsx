import React from 'react';
import { RefreshCw } from 'lucide-react';
import { enoughPaperIndexes } from '@/lib/discovery-source-status.js';

/**
 * Where the records came from, closed by default. It asks for attention only
 * when so few paper indexes answered that the list itself may mislead.
 */
export default function SourcesNote({ sources = [], onRetry = undefined, retrying = false, disabled = false, children = null }) {
  if (!sources.length) return null;
  const thin = !enoughPaperIndexes(sources);
  const silent = sources.some(source => source.status !== 'available');
  const retry = silent && onRetry && (
    <button type="button" disabled={disabled || retrying} onClick={onRetry} className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:border-primary/40 disabled:opacity-50">
      <RefreshCw size={14} aria-hidden="true" /> {retrying ? 'Retrying missing sources…' : 'Retry missing sources'}
    </button>
  );
  return (
    <div className="my-6 text-sm leading-6 text-muted-foreground">
      {thin && <p role="status" className="mb-2 font-semibold text-foreground">Few sources answered, so papers may be missing.</p>}
      {thin && retry}
      <details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-foreground underline-offset-4 hover:underline">Sources</summary>
        <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
          {sources.map(source => <li key={source.id || source.label}><span translate="no" className="text-foreground">{source.label}</span> <span>{source.status === 'available' ? 'answered' : 'did not answer this time'}</span></li>)}
        </ul>
        {children}
        {!thin && retry}
      </details>
    </div>
  );
}
