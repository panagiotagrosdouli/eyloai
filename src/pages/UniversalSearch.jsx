import React from 'react';
import { BookOpen, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import useUniversalSearch from '@/hooks/useUniversalSearch';
import SearchResultGroup from '@/components/search/SearchResultGroup';

export default function UniversalSearch() {
  const [params, setParams] = useSearchParams();
  const { query, setQuery, loading, groups, allGroups, failed, loadMore, retry } = useUniversalSearch(params.get('q') || '');
  const term = query.trim();
  const updateQuery = value => {
    setQuery(value);
    const next = new URLSearchParams(params);
    if (value) next.set('q', value); else next.delete('q');
    setParams(next, { replace: true });
  };

  return <main className="eylo-page premium-universal-search-page max-w-5xl" aria-labelledby="universal-search-title">
    <header className="mb-8"><h1 id="universal-search-title" className="eylo-page-heading">Search all of EYLO</h1><p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">Everything you saved. Files are found by name.</p></header>
    <section aria-label="Universal search controls" className="mb-8 flex items-center gap-3 rounded-2xl border border-border bg-card p-2.5 sm:p-3">
      <Search size={18} className="ml-2 shrink-0 text-muted-foreground" aria-hidden="true" />
      <input id="universal-search-input" aria-label="Search your records" autoFocus type="search" maxLength={200} value={query} onChange={event => updateQuery(event.target.value)} placeholder="Search papers, notes, projects, ideas…" className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm" />
    </section>
    {failed.length > 0 && <div role="alert" className="mb-5 flex flex-wrap items-center gap-x-4 rounded-xl border border-destructive/30 px-4 py-2 text-sm text-destructive">{failed.length > 3 ? <p>Some of your records could not be searched.</p> : <p>Partial results: {failed.join(', ')} could not be searched.</p>}<button type="button" onClick={retry} className="min-h-11 font-semibold underline">Retry</button></div>}
    {term.length < 2
      ? loading ? <p role="status" className="text-sm text-muted-foreground">Loading…</p>
        : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{allGroups.map(group => <Link key={group.type} to={group.route} className="rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/40"><span className="block text-sm font-semibold">{group.label}</span><span className="mt-2 block text-2xl font-semibold text-primary">{group.count >= 200 ? '200+' : group.count}</span></Link>)}{!allGroups.length && !failed.length && <p className="rounded-xl border border-dashed border-border p-8 text-sm text-muted-foreground sm:col-span-2 lg:col-span-3">Your saved records will appear here as soon as you add them.</p>}</div>
      : <>
        {groups.length > 0 && <div className="grid items-start gap-5 md:grid-cols-2" aria-label="Search results" aria-live="polite">{groups.map(group => <SearchResultGroup key={`${group.type}-${term}`} group={group} query={term} onMore={loadMore} />)}</div>}
        {!groups.length && <p role="status" className="rounded-2xl border border-border bg-card p-7 text-center text-sm text-muted-foreground">{loading ? 'Searching your private workspace…' : failed.length ? 'No matches in what could be searched.' : <>No saved records match “{term}”.</>}</p>}
        <p className="mt-6"><Link to={`/search?q=${encodeURIComponent(term)}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"><BookOpen size={16} aria-hidden="true" />Find papers and researchers</Link></p>
      </>}
  </main>;
}
