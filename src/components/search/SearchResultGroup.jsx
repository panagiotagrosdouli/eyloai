import React from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import SearchHighlight from './SearchHighlight';

function resultTitle(result) {
  return result.title || result.name || result.front || 'Untitled record';
}

function snippet(result) {
  return result.summary || result.description || result.content || result.notes || result.back || result.institution || result.source || '';
}

export default function SearchResultGroup({ group, query, limit = 8, onSelect = undefined }) {
  const visible = group.results.slice(0, limit);
  return <section aria-label={`${group.label} search results`} className="rounded-2xl border border-border bg-card/80 p-4 shadow-sm sm:p-5">
    <div className="mb-3 flex items-center justify-between gap-3 border-b border-border/70 pb-3">
      <h2 className="text-sm font-semibold">{group.label} <span className="font-normal text-muted-foreground">({group.count})</span></h2>
      <Search size={15} className="text-muted-foreground" aria-hidden="true" />
    </div>
    <ul className="divide-y divide-border/70">
      {visible.map(result => <li key={`${result.type}-${result.id}`} className="py-3 first:pt-0 last:pb-0">
        <Link to={result.route} onClick={() => onSelect?.(result)} className="group flex min-w-0 items-start justify-between gap-3 rounded-lg px-1 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <span className="min-w-0"><SearchHighlight text={resultTitle(result)} query={query} className="block truncate text-sm font-semibold text-foreground group-hover:text-primary" /><SearchHighlight text={snippet(result)} query={query} className="mt-1 block line-clamp-2 text-xs leading-5 text-muted-foreground" /></span>
          <ArrowRight size={15} className="mt-1 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </li>)}
    </ul>
    <Link to={`/library?q=${encodeURIComponent(query || '')}`} className="mt-4 inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-primary hover:underline">See all in Library <ArrowRight size={13} aria-hidden="true" /></Link>
  </section>;
}

