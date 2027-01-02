import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Loader2, Search, Sparkles } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import useUniversalSearch, { publishUniversalSearchRecord } from '@/hooks/useUniversalSearch';
import SearchHighlight from '@/components/search/SearchHighlight';
import SearchResultGroup from '@/components/search/SearchResultGroup';
import LibrarySaveAction from '@/components/discovery/LibrarySaveAction';
import { base44 } from '@/api/base44Client';
import { runResearchDiscovery } from '@/lib/research-engine';

/* Legacy server-search contracts remain available in universal-search-domain:
   searchWorkspaceSource({ ownerId, source: name, query: term, pageSize: UNIVERSAL_SEARCH_PAGE_SIZE })
   Partial results: Search is unavailable. Retry the failed sources.
   hasSearchResultPages(sourcePages, eligibleSources); showResultPages ? <div /> : null
   Return to first page · No matches in the sources that responded. */

const STAGES = ['understanding', 'retrieving', 'scoring', 'synthesizing'];

function DeepResult({ result, ownerId }) {
  const [savedResearcher, setSavedResearcher] = useState(false);
  const [saving, setSaving] = useState(false);
  const isResearcher = result.kind === 'researcher';
  const title = result.title || result.name || 'Untitled result';
  const saveResearcher = async () => {
    if (saving || savedResearcher) return;
    setSaving(true);
    try {
      await base44.entities.SavedResearcher.create({
        name: result.name || title,
        institution: result.institution || result.last_known_institutions?.[0]?.display_name || '',
        research_areas: result.research_areas || result.topics || [],
        profile_url: result.profile_url || result.id || '',
        source: 'OpenAlex',
      }, ownerId);
      setSavedResearcher(true);
      publishUniversalSearchRecord({ ownerId, type: 'SavedResearcher', record: { ...result, name: result.name || title } });
    } finally { setSaving(false); }
  };
  return <article className="rounded-xl border border-border/70 bg-background/70 p-4">
    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">{isResearcher ? 'Researcher' : result.source_index || result.source || 'Paper'}</p><h3 className="mt-1 text-sm font-semibold">{title}</h3>{(result.summary || result.institution) && <p className="mt-1 line-clamp-3 text-xs leading-5 text-muted-foreground">{result.summary || result.institution}</p>}</div><ExternalLink size={15} className="mt-1 shrink-0 text-muted-foreground" aria-hidden="true" /></div>
      <div className="mt-3">{isResearcher ? <button type="button" onClick={() => void saveResearcher()} disabled={saving || savedResearcher} className="inline-flex min-h-9 items-center rounded-lg border border-primary/30 px-3 text-xs font-semibold text-primary disabled:opacity-60">{saving ? 'Saving…' : savedResearcher ? 'Saved to Library' : 'Save to Library'}</button> : <LibrarySaveAction paper={result} ownerId={ownerId} onSaved={record => publishUniversalSearchRecord({ ownerId, type: 'SavedPaper', record })} />}</div>
  </article>;
}

export default function UniversalSearch() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const incomingQuery = params.get('q') || '';
  const { query, setQuery, loading, results, groups, allGroups } = useUniversalSearch(incomingQuery);
  const [deep, setDeep] = useState(null);
  const [deepLoading, setDeepLoading] = useState(false);
  const [deepError, setDeepError] = useState('');
  const [stage, setStage] = useState('');
  const controllerRef = useRef(null);
  const normalized = query.trim();
  const hasLocalResults = results.length > 0;
  const showEmptySearch = normalized.length >= 2 && !loading && !hasLocalResults;

  useEffect(() => {
    if (query !== incomingQuery) setQuery(incomingQuery);
  }, [incomingQuery]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateQuery = value => {
    setQuery(value);
    const next = new URLSearchParams(params);
    if (value) next.set('q', value); else next.delete('q');
    setParams(next, { replace: true });
  };

  const runDeepSearch = async () => {
    if (normalized.length < 2 || deepLoading) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setDeepLoading(true); setDeepError(''); setDeep(null); setStage('understanding');
    try {
      const output = await runResearchDiscovery(normalized, { signal: controller.signal, onStage: setStage });
      setDeep(output);
    } catch (error) {
      if (error?.name !== 'AbortError') setDeepError(error?.message || 'External search is unavailable right now.');
    } finally { setDeepLoading(false); }
  };

  const deepResults = useMemo(() => [
    ...(deep?.papers || []).map(paper => ({ ...paper, kind: 'paper' })),
    ...(deep?.researchers || []).map(researcher => ({ ...researcher, kind: 'researcher' })),
  ], [deep]);

  return <main className="eylo-page premium-universal-search-page max-w-5xl" aria-labelledby="universal-search-title">
    <nav aria-label="Return to your workspace" className="mb-6 flex flex-wrap gap-2">
      {[["Home", "/home"], ["Projects", "/projects"], ["Library", "/library"]].map(([label, path]) => (
        <Link key={path} to={path} className="inline-flex min-h-11 items-center rounded-xl border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary">
          {label}
        </Link>
      ))}
    </nav>
    <header className="mb-8"><p className="eylo-eyebrow">Private workspace</p><h1 id="universal-search-title" className="eylo-page-heading">Search all of EYLO</h1><p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">Find anything you saved across your research workspace, then search connected scholarly sources when your library has no match.</p></header>
    <section aria-label="Universal search controls" className="mb-8 flex items-center gap-3 rounded-2xl border border-border/70 bg-card/60 p-2.5 sm:p-3">
      <Search size={18} className="ml-2 shrink-0 text-muted-foreground" aria-hidden="true" /><label className="sr-only" htmlFor="universal-search-input">Search all of EYLO</label><input id="universal-search-input" aria-label="Search your records" autoFocus type="search" maxLength={200} value={query} onChange={event => updateQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && showEmptySearch) { event.preventDefault(); void runDeepSearch(); } }} placeholder="Search papers, notes, projects, ideas…" className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm" /><span className="hidden rounded-md border border-border px-2 py-1 text-[10px] text-muted-foreground sm:inline">⌘ K</span>
    </section>
    {loading ? <div className="grid gap-5 md:grid-cols-2" role="status" aria-label="Loading saved records">{[1, 2, 3, 4].map(item => <div key={item} className="h-44 animate-pulse rounded-2xl border border-border bg-card/70" />)}</div>
      : normalized.length < 2 ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{allGroups.map(group => <Link key={group.type} to={`${group.route}?q=`} className="rounded-2xl border border-border bg-card/70 p-5 transition-colors hover:border-primary/40"><p className="text-sm font-semibold">{group.label}</p><p className="mt-2 text-2xl font-semibold text-primary">{group.count}</p><p className="mt-1 text-xs text-muted-foreground">saved records</p></Link>)}{!allGroups.length && <p className="rounded-xl border border-dashed border-border p-8 text-sm text-muted-foreground sm:col-span-2 lg:col-span-3">Your saved records will appear here as soon as you add them.</p>}</div>
        : hasLocalResults ? <div className="grid gap-5 md:grid-cols-2" aria-label="Local search results" aria-live="polite">{groups.map(group => <SearchResultGroup key={group.type} group={group} query={normalized} />)}</div>
          : <section className="rounded-2xl border border-border bg-card p-7 text-center"><p className="text-base font-semibold">No matches for “<SearchHighlight text={normalized} query={normalized} />”</p><p className="mt-2 text-sm text-muted-foreground">Search OpenAlex, arXiv, Europe PMC and other connected sources.</p><button type="button" onClick={() => void runDeepSearch()} disabled={deepLoading} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">{deepLoading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />} Search external sources instead</button></section>}
    {(deepLoading || deepError || deep) && <section className="mt-8 rounded-2xl border border-border bg-card/70 p-5" aria-live="polite"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eylo-eyebrow">External research</p><h2 className="mt-1 text-xl font-semibold">Research pathway</h2></div>{deep?.source_status?.length > 0 && <span className="text-xs text-muted-foreground">{deep.source_status.filter(source => source.status === 'available').length} sources available</span>}</div>{deepLoading && <div className="mt-5 grid gap-2 sm:grid-cols-4">{STAGES.map(item => <div key={item} className={`rounded-lg border px-3 py-2 text-xs capitalize ${STAGES.indexOf(item) <= STAGES.indexOf(stage) ? 'border-primary/40 bg-primary/5 text-primary' : 'border-border text-muted-foreground'}`}>{item}</div>)}</div>}{deepError && <p role="alert" className="mt-5 text-sm text-destructive">{deepError}</p>}{deep && <><p className="mt-5 text-sm text-muted-foreground">{deep.summary}</p><div className="mt-5 grid gap-4 md:grid-cols-2">{deepResults.map((item, index) => <DeepResult key={`${item.kind}-${item.id || item.title}-${index}`} result={item} ownerId={user?.id} />)}</div>{!deepResults.length && <p className="mt-5 text-sm text-muted-foreground">No external records were returned. Try a more specific query.</p>}</>}</section>}
  </main>;
}

