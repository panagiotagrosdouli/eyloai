import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { getUsableSession } from '@/lib/supabaseClient';
import { runEyraDiscovery } from '@/lib/eyra-engine';
import { persistDiscoveryHistory } from '@/lib/discovery-history.mjs';
import { useToast } from '@/components/ui/use-toast';
import { Link, useSearchParams } from 'react-router-dom';
import { SearchHeroCompact } from '@/components/discovery/SearchHero';
import GuidedSearch from '@/components/discovery/GuidedSearch';
import DiscoveryResults from '@/components/discovery/DiscoveryResults';
import LoadingState from '@/components/discovery/LoadingState';
import EyraHome from '@/components/dashboard/EyraHome';
import PersonalizedDashboard from '@/components/dashboard/PersonalizedDashboard';
import WorkspaceProductHub from '@/components/dashboard/WorkspaceProductHub';
import PersonalizedOnboarding from '@/components/dashboard/PersonalizedOnboarding';

export default function Home({ searchOnly = false }) {
  const { user } = useAuth();
  if (!user?.id) return <div className="eylo-page">Sign in to open your private research workspace.</div>;
  return <OwnedHome key={user.id} ownerId={user.id} searchOnly={searchOnly} />;
}

function OwnedHome({ ownerId, searchOnly }) {
  const [state, setState] = useState(searchOnly ? 'search' : 'dashboard'); // dashboard | search | loading | results
  const [results, setResults] = useState(null);
  const [historyStatus, setHistoryStatus] = useState('idle');
  const [progress, setProgress] = useState(null);
  const [currentQuery, setCurrentQuery] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSearchId = useRef(0);
  const activeSearchController = useRef(null);
  const { toast } = useToast();

  const handleSearch = async (request) => {
    const topic = typeof request === 'string' ? request.trim() : String(request?.topic || request?.query || '').trim();
    if (!topic) return;
    activeSearchController.current?.abort();
    const controller = new AbortController();
    activeSearchController.current = controller;
    const searchId = ++activeSearchId.current;
    setHistoryStatus('idle');
    setResults(null);
    setState('loading');
    setCurrentQuery(topic);
    setProgress({ status: 'loading', papers: [], researchers: [], institutions: [] });

    try {
      await getUsableSession({ required: true, validate: true, expectedUserId: ownerId, signal: controller.signal });
      if (controller.signal.aborted || searchId !== activeSearchId.current) return;
      const finalResults = await runEyraDiscovery(request, (partial) => {
        if (controller.signal.aborted) return;
        if (searchId !== activeSearchId.current) return;
        setProgress({ ...partial });
      }, { signal: controller.signal, ownerId });
      if (controller.signal.aborted || searchId !== activeSearchId.current) return;
      await getUsableSession({ required: true, validate: true, expectedUserId: ownerId, signal: controller.signal });
      if (controller.signal.aborted || searchId !== activeSearchId.current) return;
      // Only the final result owns the automatic history write. Progress
      // notifications never replace a confirmed receipt or issue another insert.
      const isCurrent = () => !controller.signal.aborted && searchId === activeSearchId.current;
      setHistoryStatus('pending');
      setResults(finalResults);
      setState('results');
      const history = await persistDiscoveryHistory({
        ownerId, topic, finalResults, isCurrent,
        create: (record, expectedOwnerId) => base44.entities.SearchHistory.create(record, expectedOwnerId),
      });
      if (!isCurrent()) return;
      if (history.status === 'confirmed') {
        setResults(current => ({ ...current, search_history_id: history.id }));
        setHistoryStatus('confirmed');
      } else if (history.status === 'unconfirmed') {
        setHistoryStatus('unconfirmed');
      }
    } catch (err) {
      if (controller.signal.aborted || searchId !== activeSearchId.current) return;
      toast({ title: 'Research request failed', description: err instanceof Error ? err.message : 'Please try your research request again.', variant: 'destructive' });
      setState(searchOnly ? 'search' : 'dashboard');
    } finally {
      if (activeSearchController.current === controller) activeSearchController.current = null;
    }
  };

  useEffect(() => () => {
    activeSearchId.current += 1;
    activeSearchController.current?.abort();
  }, []);

  useEffect(() => {
    const sharedQuery = searchParams.get('q')?.trim();
    if (!sharedQuery) return;
    const sharedRequest = {
      topic: sharedQuery,
      level: searchParams.get('level') || 'researcher',
      goal: searchParams.get('goal') || 'review',
      recency: searchParams.get('recency') || 'balanced',
    };
    setSearchParams({}, { replace: true });
    handleSearch(sharedRequest);
  // This handoff runs once for each URL-provided query.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  if (state === 'loading') {
    return <LoadingState query={currentQuery} progress={progress} />;
  }

  if (state === 'results') {
    return (
      <div>
        <SearchHeroCompact onSearch={handleSearch} currentQuery={currentQuery} onBack={() => { activeSearchId.current += 1; activeSearchController.current?.abort(); activeSearchController.current = null; setState(searchOnly ? 'search' : 'dashboard'); }} />
        <DiscoveryResults key={activeSearchId.current} results={results} historyStatus={historyStatus} onNewSearch={handleSearch} />
      </div>
    );
  }

  if (state === 'search') {
    return (
      <div className="eylo-page">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">EYRA-assisted literature analysis</p>
            <h1 className="eylo-page-heading mt-2">Build your evidence base.</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">Search scholarly work, set the scope, then follow the papers and researchers behind each result.</p>
          </div>
          <Link to="/home" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-foreground transition hover:border-primary/30 hover:text-primary">
            <span aria-hidden="true">←</span> Workspace
          </Link>
        </div>
        <nav aria-label="EYLO academic tools" className="mb-5 grid gap-3 sm:grid-cols-3">
          <Link to="/search" className="rounded-xl border border-primary/40 bg-primary/5 px-5 py-4 text-sm font-semibold">Papers <span className="mt-1 block text-xs font-normal text-muted-foreground">Search scientific publications</span></Link>
          <Link to="/academics" className="rounded-xl border border-border bg-card px-5 py-4 text-sm font-semibold">Academics <span className="mt-1 block text-xs font-normal text-muted-foreground">Find researchers and supervisors</span></Link>
          <Link to="/find-phd" className="rounded-xl border border-border bg-card px-5 py-4 text-sm font-semibold">Find a PhD <span className="mt-1 block text-xs font-normal text-muted-foreground">Explore doctoral research roles</span></Link>
        </nav>
        <section aria-label="Research search" className="eylo-surface p-5 sm:p-8">
          <GuidedSearch key={currentQuery || "new-search"} onSearch={handleSearch} initialTopic={currentQuery} defaultLevel="researcher" />
          <p className="mt-4 border-t border-border/60 pt-4 text-xs leading-5 text-muted-foreground">Retrieved papers link to their academic sources. EYLO retrieves source-linked academic records independently. EYRA can help interpret them, but AI availability does not determine whether the evidence remains accessible.</p>
        </section>
      </div>
    );
  }

  return <><EyraHome onSearch={handleSearch} /><WorkspaceProductHub ownerId={ownerId} /><details className="eylo-page mx-auto max-w-7xl pb-4"><summary className="cursor-pointer rounded-xl border border-border p-4 text-sm font-semibold">Getting started with EYLO</summary><PersonalizedOnboarding /></details><details className="premium-workspace-more eylo-page mx-auto max-w-7xl pb-12"><summary className="min-h-11 cursor-pointer rounded-xl border border-border bg-card px-5 py-4 text-sm font-semibold text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">More from your workspace — tasks, calendar and saved work</summary><div className="pt-6"><PersonalizedDashboard /></div></details></>;
}
