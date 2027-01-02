import React, { useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import SearchHighlight from './SearchHighlight';

const titleOf = result => result.title || result.name || result.front || 'Untitled record';
const snippetOf = result => [result.summary, result.description, result.content, result.notes, result.back, result.institution, result.source].find(value => typeof value === 'string' && value.trim()) || '';

export default function SearchResultGroup({ group, query, limit = 8, onMore = undefined }) {
  const [all, setAll] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const visible = all ? group.results : group.results.slice(0, limit);
  const more = async () => {
    setAll(true); setFailed(false);
    if (!group.more || !onMore) return;
    setLoading(true);
    try { await onMore(group.source); } catch { setFailed(true); } finally { setLoading(false); }
  };
  return <section aria-label={`${group.label} search results`} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
    <h2 className="mb-2 text-sm font-semibold">{group.label} <span className="font-normal text-muted-foreground">({group.count})</span></h2>
    <ul className="divide-y divide-border/70">
      {visible.map(result => <li key={`${result.type}-${result.id}`} className="py-2">
        <Link to={result.route} aria-label={titleOf(result)} className="group flex min-h-11 min-w-0 items-center justify-between gap-3 rounded-lg px-1 py-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <span className="min-w-0"><SearchHighlight text={titleOf(result)} query={query} className="block truncate text-sm font-semibold text-foreground group-hover:text-primary" /><SearchHighlight text={snippetOf(result)} query={query} className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground" /></span>
          <ArrowRight size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      </li>)}
    </ul>
    {(visible.length < group.results.length || group.more) && <button type="button" disabled={loading} onClick={() => void more()} className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary hover:underline disabled:opacity-60">{loading && <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}Show more</button>}
    {failed && <p role="alert" className="text-sm text-destructive">More records could not be loaded. Try again.</p>}
  </section>;
}
