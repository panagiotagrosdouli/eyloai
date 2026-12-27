import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { UNIVERSAL_SEARCH_PAGE_SIZE, UNIVERSAL_SEARCH_SOURCES, hasSearchResultPages } from '@/lib/universal-search-domain.mjs';
import { searchWorkspaceSource } from '@/services/universal-search';
import { currentSearchSnapshot } from '@/lib/workspace-search-session.mjs';

const LABELS = { all: 'All sources', Project: 'Projects', Note: 'Notes', LifeTask: 'Tasks and study', LifeGoal: 'Goals', FlashcardDeck: 'Flashcards', LearningCourse: 'Learning courses', LearningLesson: 'Learning lessons', CalendarEvent: 'Calendar', SavedPaper: 'Saved research', Idea: 'Ideas', EyloFile: 'EYLO Files' };

export default function UniversalSearch() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const incomingQuery = searchParams.get('q') || '';
  return user?.id ? <OwnedUniversalSearch key={JSON.stringify([user.id, incomingQuery])} ownerId={user.id} incomingQuery={incomingQuery} /> : null;
}

function OwnedUniversalSearch({ ownerId, incomingQuery }) {
  const generation = useRef(0);
  const [snapshot, setSnapshot] = useState(null);
  const [query, setQuery] = useState(incomingQuery);
  const [source, setSource] = useState('all');
  const [pages, setPages] = useState({});
  const activeSnapshot = currentSearchSnapshot(snapshot, query, source, pages);
  const sourcePages = activeSnapshot?.sourcePages || {};
  const failed = activeSnapshot?.failed || [];
  const loading = query.trim().length >= 2 && query.trim().length <= 200 && !activeSnapshot;
  const eligibleSources = source === 'all' ? UNIVERSAL_SEARCH_SOURCES : [source];

  useEffect(() => {
    generation.current += 1;
    setSnapshot(null);
    const currentGeneration = generation.current;
    const term = query.trim();
    if (term.length < 2 || term.length > 200) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const results = await Promise.allSettled(eligibleSources.map(name => searchWorkspaceSource({
        ownerId, source: name, query: term, page: pages[name] || 1, pageSize: UNIVERSAL_SEARCH_PAGE_SIZE, signal: controller.signal,
      })));
      if (currentGeneration !== generation.current || controller.signal.aborted) return;
      const next = {};
      const failures = [];
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') next[eligibleSources[index]] = result.value;
        else failures.push(eligibleSources[index]);
      });
      setSnapshot({ query, source, pages, sourcePages: next, failed: failures });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [ownerId, query, source, pages]);

  const showResultPages = hasSearchResultPages(sourcePages, eligibleSources);

  return <main className="eylo-page premium-universal-search-page max-w-5xl" aria-labelledby="universal-search-title">
    <header className="mb-10"><p className="eylo-eyebrow">Private workspace</p><h1 id="universal-search-title" className="eylo-page-heading">Search your workspace</h1><p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">Find your saved projects, notes, tasks and research. Files are searched by name or note, not content.</p></header>
    <section aria-label="Workspace search controls" className="premium-universal-search-controls mb-8 flex flex-wrap gap-3 rounded-2xl border border-border/70 bg-card/60 p-2.5 sm:p-3">
      <label className="flex min-w-0 flex-1 basis-56 items-center gap-2 rounded-xl border border-border bg-background/70 px-3"><Search size={16} className="text-muted-foreground" aria-hidden="true"/><span className="sr-only">Search your records</span><input id="universal-search-input" aria-label="Search your records" autoFocus type="search" maxLength={200} value={query} onChange={event => { setQuery(event.target.value); setPages({}); }} placeholder="Search at least 2 characters" className="min-h-11 w-full bg-transparent text-base sm:text-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"/></label>
      <label className="sr-only" htmlFor="universal-source">Filter by source</label><select id="universal-source" value={source} onChange={event => { setSource(event.target.value); setPages({}); }} className="min-h-11 w-full rounded-xl border border-border bg-background/70 px-3 text-base sm:w-auto sm:text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"><option value="all">All sources</option>{UNIVERSAL_SEARCH_SOURCES.map(name => <option key={name} value={name}>{LABELS[name]}</option>)}</select>
    </section>
    {failed.length > 0 && <div role="alert" className="mb-4 rounded-lg border border-destructive/30 px-4 py-3 text-sm text-destructive">Partial results: {failed.map(name => LABELS[name]).join(', ')} could not be searched. The result count excludes these sources. <button type="button" onClick={() => { setPages(current => ({ ...current })); }} className="ml-2 underline">Retry</button></div>}
    {loading ? <p role="status" aria-live="polite" className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">Searching your private workspace…</p>
      : query.trim().length < 2 ? <p className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">Enter at least two characters to search {eligibleSources.length} sources.</p>
        : query.trim().length > 200 ? <p role="alert" className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">Search must be 200 characters or fewer.</p>
        : showResultPages ? <div className="grid gap-5 lg:grid-cols-2" aria-label="Search results" aria-live="polite" aria-atomic="false">{eligibleSources.filter(name => sourcePages[name]).map(name => {
          const pageData = sourcePages[name];
          return <section key={name} className="rounded-2xl border border-border bg-card p-5 shadow-sm" aria-label={`${LABELS[name]} search results`}><div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3"><p className="text-sm font-semibold">{LABELS[name]} <span className="font-normal text-muted-foreground">({pageData.total})</span></p><span className="text-xs text-muted-foreground">Page {pageData.page} of {pageData.pages}</span></div>{pageData.items.length === 0 && pageData.page > 1 && <p role="status" className="mb-3 text-sm text-muted-foreground">No records on this page. Results may have changed. <button type="button" className="underline" onClick={() => setPages(current => ({ ...current, [name]: 1 }))}>Return to first page</button>.</p>}<ul className="divide-y divide-border">{pageData.items.map(item => <li key={item.id} className="py-3 first:pt-0 last:pb-0"><Link to={item.href} className="rounded-sm font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{item.title}</Link>{item.snippet && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.snippet}</p>}</li>)}</ul><div className="mt-4 flex justify-between"><button type="button" disabled={pageData.page <= 1 || loading} onClick={() => setPages(current => ({ ...current, [name]: pageData.page - 1 }))} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border px-3 text-sm disabled:opacity-50"><ChevronLeft size={15} aria-hidden="true"/>Previous</button><button type="button" disabled={pageData.page >= pageData.pages || loading} onClick={() => setPages(current => ({ ...current, [name]: pageData.page + 1 }))} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border px-3 text-sm disabled:opacity-50">Next<ChevronRight size={15} aria-hidden="true"/></button></div></section>;
        })}</div>
          : <p className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">{failed.length ? (failed.length === eligibleSources.length ? 'Search is unavailable. Retry the failed sources.' : 'No matches in the sources that responded. Other sources could not be searched.') : <>No saved records match “{query.trim()}”.</>}</p>}
  </main>;
}

