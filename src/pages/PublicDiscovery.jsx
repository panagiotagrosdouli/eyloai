import { CampusPhoto, PaperInstitution, ResearcherPhoto } from '@/components/discovery/ResearchPhotos';
import SkipToContent from '@/components/SkipToContent';
import { createDiscoverySourceSession, retainDiscoveryPapers } from '@/lib/discovery-source-session.mjs';
import SourceRecordDetails from '@/components/discovery/SourceRecordDetails';
import LibrarySaveAction from '@/components/discovery/LibrarySaveAction';
import LanguageSelect from '@/components/marketing/LanguageSelect';
import ThemeToggle from '@/components/marketing/ThemeToggle';
import '@/pages/landing.css';
import '@/components/layout/premium-public-surfaces.css';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { writeGuestHandoff } from '@/lib/guest-handoff.mjs';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { discoveryBrowserScope, readDiscoveryBrowserList, writeDiscoveryBrowserList } from '@/lib/discovery-browser-storage.mjs';
import {
  AlertTriangle, ArrowLeft, ArrowRight, BookOpen, Loader2,
  RefreshCw, Search, ShieldCheck, Users, Download, Bookmark, BookmarkCheck, Clock3, GraduationCap, PanelsTopLeft, Trash2,
} from 'lucide-react';
import { searchAllPapersWithStatus, searchOpenAlexAuthors, searchResearchPeopleByPublications, searchOpenAlexInstitutions, combineInstitutions } from '@/lib/eyra-api';
import { buildResearchWorkspaceSignupHref, buildResearchWorkspacePath } from '@/lib/discovery/workspaceSignup';
import { countAvailablePaperIndexes, formatUnavailableSource, PAPER_INDEX_SOURCE_IDS } from '@/lib/discovery-source-status';
import { publicationTypeLabel } from '@/lib/publication-type-label';
import GuidedSearch, { normalizeDiscoveryRequest } from '@/components/discovery/GuidedSearch';
import BrandLogo from '@/components/brand/BrandLogo';
import VoiceSearchButton from '@/components/discovery/VoiceSearchButton';
import UniversalSearch from '@/pages/UniversalSearch';
import EvidenceTable from '@/components/discovery/EvidenceTable';
import EvidenceJourneyNav from '@/components/journey/EvidenceJourneyNav';
import { toBibTeX, toRIS } from '@/utils/citation-export';

function EmptyState({ children }) {
  return <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{children}</div>;
}

// Legacy unscoped search history has no known owner; never silently attribute
// it to another account using the same device.
function browserStores() {
  if (typeof window === 'undefined') return {};
  try { return { local: window.localStorage, session: window.sessionStorage }; }
  catch { return {}; }
}

function PaperCard({ paper, saved = false, onToggleSave, ownerId = '' }) {
  return (
    <article className="premium-public-paper group rounded-xl border border-[var(--company-border)] bg-card p-5 transition-colors hover:border-[var(--company-border)] hover:shadow-[0_18px_45px_-34px_rgba(16,43,73,0.35)] sm:p-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-primary">{paper.source_index || paper.source}</span>
        <span className="text-[10px] text-muted-foreground">{paper.year || 'Year unavailable'}</span>
        <span className="text-[10px] text-muted-foreground">{publicationTypeLabel(paper.type)}</span>
        {paper.open_access && <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[9px] font-semibold text-emerald-400">Open access</span>}
      </div>
      <h3 className="premium-public-paper-title font-serif text-lg font-normal leading-7 text-foreground sm:text-xl">{paper.title}</h3>
      <p className="mt-2 text-xs text-muted-foreground">{paper.authors || 'Authors unavailable'}</p>
      <PaperInstitution institution={paper.lead_institution} />
      {(paper.is_retracted === true || paper.publication_status === 'retracted') && <p className="mt-2 text-sm font-medium text-red-700 dark:text-red-300">Retracted publication — do not rely on its findings as valid evidence. Consult the original source for the retraction notice.</p>}
      {(paper.year_conflict === true || paper.publication_date_conflict === true) && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Publication dates differ across scholarly sources. Check the original records before using the date in a citation or evidence review.</p>}
      {paper.possible_publication_version === true && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">A possible preprint/publication counterpart appears in these results. Version identity is unverified; compare the original sources before counting them as independent studies.</p>}
          {paper.identity_warning && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Bibliographic identity is incomplete. This record was kept separate and is not treated as a verified publication.</p>}
      {paper.summary && <p className="mt-4 line-clamp-3 text-sm leading-6 text-muted-foreground">{paper.summary}</p>}
      <div className="premium-public-paper-footer mt-5 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[10px] text-muted-foreground">{(paper.cited_by_count || 0).toLocaleString()} citations · context, not a quality score</span>
        <div className="flex flex-wrap items-center gap-3">
          {ownerId && <LibrarySaveAction key={JSON.stringify([ownerId, paper.doi, paper.id, paper.url, paper.title])} ownerId={ownerId} paper={paper} />}
          {onToggleSave && <button type="button" onClick={() => onToggleSave(paper)} aria-label={saved ? 'Remove saved paper' : 'Save paper'} aria-pressed={saved} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--company-border)] px-2.5 py-2 text-xs font-semibold text-[var(--company-muted)] hover:bg-[var(--company-soft)]">{saved ? <BookmarkCheck size={15}/> : <Bookmark size={15}/>} {saved ? 'Bookmarked' : 'Bookmark in browser'}</button>}
          {paper.url && <SourceRecordDetails record={paper} />}
        </div>
      </div>
    </article>
  );
}

function PaperGroup({ title, eyebrow, description, papers, savedIds, onToggleSave, ownerId = '' }) {
  if (!papers.length) return null;
  return (
    <section>
      <div className="mb-5 max-w-3xl">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">{eyebrow}</p>
        <h2 className="mt-1 font-heading text-2xl font-bold">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      <div className="premium-public-paper-list grid gap-4 lg:grid-cols-2">{papers.map(paper => <PaperCard key={paper._dedupeKey || paper.id || paper.title} paper={paper} saved={savedIds?.has(paper.url || paper.id || paper.title)} onToggleSave={onToggleSave} ownerId={ownerId} />)}</div>
    </section>
  );
}

function PublicDiscoveryContent() {
  const { status: authStatus, user, initializeAuth } = useAuth();
  const scope = useMemo(() => discoveryBrowserScope(authStatus, user?.id), [authStatus, user?.id]);
  const scopeKey = scope ? `${scope.storage}:${scope.namespace}` : '';
  const libraryOwnerId = authStatus === 'authenticated' ? user?.id || '' : '';
  const [params, setParams] = useSearchParams();
  const initialQuery = params.get('q') || '';
  const level = params.get('level') || 'researcher';
  const goal = params.get('goal') || 'review';
  const recency = params.get('recency') || 'balanced';
  const refined = Boolean(initialQuery);
  const workspaceHref = authStatus === 'authenticated' ? buildResearchWorkspacePath(initialQuery) : buildResearchWorkspaceSignupHref(initialQuery);
  const workspaceLabel = authStatus === 'authenticated' ? 'Create research project' : 'Save research';
  const canvasHref = `/canvas${initialQuery ? `?q=${encodeURIComponent(initialQuery)}` : ''}`;
  const [query, setQuery] = useState(initialQuery);
  const [data, setData] = useState({ papers: [], researchers: [], institutions: [] });
  const [loading, setLoading] = useState(refined);
  const [error, setError] = useState('');
  const [sourceStatus, setSourceStatus] = useState([]);
  const [searchedAs, setSearchedAs] = useState('');
  const [allPeople, setAllPeople] = useState(false);
  const shownPeople = allPeople ? data.researchers : data.researchers.slice(0, 4);
  const sourceSessionRef = useRef(null);
  const retryMissing = useRef(false);
  const [retrying, setRetrying] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [paperPage, setPaperPage] = useState(2);
  const [europePmcCursor, setEuropePmcCursor] = useState(null);
  const [paging, setPaging] = useState(false);
  const [pageNotice, setPageNotice] = useState('');
  const pageController = useRef(null);
  const [activePanel, setActivePanel] = useState('discover');
  const [showRefinement, setShowRefinement] = useState(false);
  const [savedState, setSavedState] = useState({ scopeKey: '', values: [] });
  const [historyState, setHistoryState] = useState({ scopeKey: '', values: [] });
  // Hide records immediately when the current identity changes, before
  // effects run, preventing any flash of another account's research.
  const savedPapers = savedState.scopeKey === scopeKey ? savedState.values : [];
  const searchHistory = historyState.scopeKey === scopeKey ? historyState.values : [];
  const savedIds = useMemo(() => new Set(savedPapers.map(paper => paper.url || paper.id || paper.title)), [savedPapers]);

  // Picked papers follow the visitor through sign-up, and only if they ask.
  const guestPicks = scope?.namespace === 'guest' ? savedPapers.length : 0;
  const keepGuestPicks = () => { if (guestPicks) writeGuestHandoff(window.localStorage, { query: initialQuery || searchHistory[0]?.query, papers: savedPapers }); };

  const toggleSavedPaper = paper => {
    if (!scope) return;
    const identity = paper.url || paper.id || paper.title;
    if (!identity) return;
    const previous = readDiscoveryBrowserList(scope, 'saved', browserStores());
    const exists = previous.some(item => (item.url || item.id || item.title) === identity);
    const next = exists ? previous.filter(item => (item.url || item.id || item.title) !== identity)
      : [{ id: paper.id, doi: paper.doi, url: paper.url, title: paper.title, authors: paper.authors, year: paper.year, source: paper.source, source_index: paper.source_index, type: paper.type, summary: paper.summary, cited_by_count: paper.cited_by_count, open_access: paper.open_access, is_retracted: paper.is_retracted === true, publication_status: paper.publication_status, year_conflict: paper.year_conflict === true, publication_date_conflict: paper.publication_date_conflict === true }, ...previous].slice(0, 100);
    if (writeDiscoveryBrowserList(scope, 'saved', next, browserStores())) {
      setSavedState({ scopeKey, values: next });
    }
  };

  const navigatePanel = panel => {
    setActivePanel(panel);
    if (panel !== 'saved' && panel !== 'history') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    // /search is public and bypasses PublicEntry; restore the auth identity
    // explicitly before reading or writing any locally saved research.
    if (authStatus === 'idle') void initializeAuth();
  }, [authStatus, initializeAuth]);

  useEffect(() => {
    setSavedState({ scopeKey, values: readDiscoveryBrowserList(scope, 'saved', browserStores()) });
    setHistoryState({ scopeKey, values: readDiscoveryBrowserList(scope, 'history', browserStores()) });
  }, [scope, scopeKey]);

  useEffect(() => setQuery(initialQuery), [initialQuery]);

  useEffect(() => {
    if (!scope) return;
    const queryValue = initialQuery.trim();
    if (!queryValue) return;
    const previous = readDiscoveryBrowserList(scope, 'history', browserStores());
    const next = [{ query: queryValue, date: new Date().toISOString() }, ...previous.filter(item => item?.query?.toLowerCase() !== queryValue.toLowerCase())].slice(0, 25);
    if (writeDiscoveryBrowserList(scope, 'history', next, browserStores())) {
      setHistoryState({ scopeKey, values: next });
    }
  }, [initialQuery, scope, scopeKey]);

  useEffect(() => {
    if (!refined) {
      sourceSessionRef.current = null;
      retryMissing.current = false;
      setRetrying(false);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    let active = true;
    const profile = normalizeDiscoveryRequest({ topic: initialQuery, level, goal, recency });

    const reuse = retryMissing.current && sourceSessionRef.current?.matches(profile);
    retryMissing.current = false;
    if (!reuse) sourceSessionRef.current = createDiscoverySourceSession(profile);
    const sourceSession = sourceSessionRef.current;
    // A null cursor can also mean the reader has exhausted all later pages.
    const retainCursor = reuse && sourceSession.has('europe_pmc');
    const strict = { throwOnError: true, signal };

    const retrieve = async () => {
      pageController.current?.abort();
      pageController.current = null;
      setPaging(false);
      setRetrying(Boolean(reuse));
      if (!reuse) {
        setPaperPage(2); setEuropePmcCursor(null); setPageNotice('');
        setLoading(true);
        setError('');
        setSourceStatus([]);
        setAllPeople(false);
        setData({ papers: [], researchers: [], institutions: [] });
      }

      let topicPeople;
      const [paperResult, researcherResult, institutionResult] = await Promise.allSettled([
        searchAllPapersWithStatus(initialQuery, { ...profile, limit: 24, sourceSession, signal }),
        Promise.allSettled([
          sourceSession.run('openalex_authors', () => searchOpenAlexAuthors(initialQuery, 8, { ...strict, publicationFallback: false }), signal),
          sourceSession.run('openalex_authorships', () => searchResearchPeopleByPublications(initialQuery, 12, strict), signal),
        ]).then(outcomes => {
          if (outcomes.every(outcome => outcome.status === 'rejected')) throw new Error('Researcher sources unavailable');
          const direct = outcomes[0].status === 'fulfilled' ? outcomes[0].value : [];
          const fromPapers = outcomes[1].status === 'fulfilled' ? outcomes[1].value : [];
          topicPeople = fromPapers;
          return [...direct, ...fromPapers.filter(person => !direct.some(author => author.id === person.id))].slice(0, 12);
        }),
        sourceSession.run('openalex_institutions', () => searchOpenAlexInstitutions(initialQuery, 6, strict), signal),
      ]);
      if (!active) return;

      const paperBundle = paperResult.status === 'fulfilled'
        ? paperResult.value
        : { papers: [], searched_as: '', europe_pmc_cursor: null, source_status: [
            { id: 'paper_indexes', label: 'Scholarly paper indexes', status: 'unavailable', count: 0 },
          ] };
      const researchers = researcherResult.status === 'fulfilled' ? researcherResult.value : [];
      const institutions = combineInstitutions(institutionResult.status === 'fulfilled' ? institutionResult.value : [], topicPeople);
      const nextSourceStatus = [
        ...(paperBundle.source_status || []),
        {
          id: 'researchers',
          label: 'OpenAlex researchers',
          status: researcherResult.status === 'fulfilled' ? 'available' : 'unavailable',
          count: researchers.length,
        },
        {
          id: 'institutions',
          label: 'OpenAlex institutions',
          status: institutionResult.status === 'fulfilled' ? 'available' : 'unavailable',
          count: institutions.length,
        },
      ];
      const nextData = { papers: paperBundle.papers || [], researchers, institutions };
      const totalRecords = nextData.papers.length + researchers.length + institutions.length;
      const availablePaperIndexCount = countAvailablePaperIndexes(nextSourceStatus);

      if (reuse && paperResult.status === 'rejected') throw new Error('Retry failed');
      setError('');
      setSourceStatus(nextSourceStatus);
      setSearchedAs(paperBundle.searched_as || '');
      setData(previous => reuse
        ? { ...nextData, papers: retainDiscoveryPapers(previous.papers, nextData.papers) }
        : nextData);
      if (!retainCursor) setEuropePmcCursor(paperBundle.europe_pmc_cursor || null);
      setRetrying(false);
      if (!totalRecords) {
        const paperStatuses = nextSourceStatus.filter(source => PAPER_INDEX_SOURCE_IDS.includes(source.id));
        if (paperStatuses.length === PAPER_INDEX_SOURCE_IDS.length && paperStatuses.every(source => 'error_code' in source && ['DISCOVERY_RATE_LIMIT_UNAVAILABLE', 'PROVIDER_COORDINATION_UNAVAILABLE'].includes(source.error_code))) {
          setError('EYLO’s research connection is temporarily unavailable. Please try again later. This does not establish that the scholarly sources themselves are unavailable.');
        } else if (paperStatuses.length === PAPER_INDEX_SOURCE_IDS.length && paperStatuses.every(source => 'error_code' in source && source.error_code === 'DISCOVERY_RATE_LIMITED')) {
          setError('EYLO’s search request limit has been reached. Please wait before retrying.');
        } else if (availablePaperIndexCount === PAPER_INDEX_SOURCE_IDS.length) {
          setError('No strong live records matched this exact framing. Add a method, application, population or date range.');
        } else if (availablePaperIndexCount > 0) {
          setError(`No records came back from the ${availablePaperIndexCount} of ${PAPER_INDEX_SOURCE_IDS.length} paper indexes that responded. Other indexes were unavailable, so this does not establish that no literature exists.`);
        } else {
          setError('The scholarly paper indexes are temporarily unavailable. No records have been invented.');
        }
      }
      setLoading(false);
    };

    retrieve().catch(() => {
      if (!active) return;
      setRetrying(false);
      if (reuse) {
        setPageNotice('Could not refresh missing sources. Your existing results are still available.');
        return;
      }
      setError('The live research indexes could not be reached. No records have been invented.');
      setLoading(false);
    });
    return () => { active = false; controller.abort(); pageController.current?.abort(); pageController.current = null; };
  }, [attempt, goal, initialQuery, level, recency, refined]);

  const loadMorePapers = async () => {
    if (loading || retrying || pageController.current || paperPage > 200) return;
    const controller = new AbortController();
    pageController.current = controller;
    setPaging(true); setPageNotice('');
    try {
      const batch = await searchAllPapersWithStatus(initialQuery, { level, goal, recency, limit: 24, page: paperPage, europePmcCursor, signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!batch.available_source_count) throw new Error('Research connection unavailable. Retry this page later.');
      const known = new Set(data.papers.map(paper => paper._dedupeKey || paper.id));
      const fresh = batch.papers.filter(paper => !known.has(paper._dedupeKey || paper.id));
      setData(previous => ({ ...previous, papers: [...previous.papers, ...fresh] }));
      setEuropePmcCursor(batch.europe_pmc_cursor || null);
      setPaperPage(previous => previous + 1);
      setPageNotice(`${fresh.length} additional unique papers loaded.${batch.unavailable_source_count ? ' Some indexes did not respond.' : ''}`);
    } catch (failure) {
      if (!controller.signal.aborted) setPageNotice(failure instanceof Error ? failure.message : 'Unable to load more papers.');
    } finally {
      if (pageController.current === controller) { pageController.current = null; if (!controller.signal.aborted) setPaging(false); }
    }
  };

  const submitHeader = event => {
    event.preventDefault();
    const value = query.trim();
    if (value) {
      setActivePanel('discover');
      setParams({ q: value, level, goal, recency });
    } else event.currentTarget.querySelector('input').focus();
  };

  const runGuidedSearch = request => {
    setActivePanel('discover');
    setShowRefinement(false);
    const profile = normalizeDiscoveryRequest(request);
    setParams({
      q: profile.topic,
      level: profile.level,
      goal: profile.goal,
      recency: profile.recency,
    });
  };

  const groups = useMemo(() => {
    const papers = data.papers || [];
    const start = papers.filter(paper => paper.discovery_category === 'start_here').slice(0, 3);
    const latest = papers.filter(paper => paper.discovery_category === 'latest' && !start.includes(paper)).slice(0, 8);
    const foundational = papers.filter(paper => paper.discovery_category === 'foundational' && !start.includes(paper)).slice(0, 6);
    const used = new Set([...start, ...latest, ...foundational].map(paper => paper._dedupeKey || paper.id));
    const relevant = papers.filter(paper => !used.has(paper._dedupeKey || paper.id));
    return { start, latest, foundational, relevant };
  }, [data.papers]);

  const exportCitations = format => {
    const papers = data.papers || [];
    if (!papers.length) return;
    const content = format === 'bib' ? toBibTeX(papers) : toRIS(papers);
    const blob = new Blob([content], { type: format === 'bib' ? 'application/x-bibtex;charset=utf-8' : 'application/x-research-info-systems;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'eylo-references.' + format;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const sourceIndexes = [...new Set((data.papers || []).map(paper => paper.source_index || paper.source).filter(Boolean))];
  const unavailableSources = sourceStatus.filter(source => source.status === 'unavailable');
  const availableSources = sourceStatus.filter(source => source.status === 'available');
  const availablePaperIndexCount = countAvailablePaperIndexes(sourceStatus);

  return (
    <main className="eylo-company eylo-public-discovery premium-public-discovery min-h-screen bg-[var(--company-surface)] text-[var(--company-ink)]">
      <SkipToContent />
      <header className="sticky top-0 z-30 border-b border-[var(--company-border)] bg-[var(--company-surface)] backdrop-blur-xl">
        <div className="mx-auto flex min-h-[76px] max-w-[1500px] flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap sm:px-8 sm:py-0">
          <Link to={authStatus === 'authenticated' ? '/home' : '/'} className="flex items-center gap-2 text-sm font-semibold" aria-label={authStatus === 'authenticated' ? 'Back to workspace' : 'Back to EYLO'}><ArrowLeft size={15} /><BrandLogo brand="eylo" size="nav" priority /></Link>
          {authStatus === 'authenticated' && (
            <nav aria-label="Return to your workspace" className="order-last flex w-full flex-wrap gap-2 sm:order-none sm:w-auto">
              {[['Home', '/home'], ['Projects', '/projects'], ['Library', '/library']].map(([label, path]) => (
                <Link key={path} to={path} className="inline-flex min-h-12 items-center rounded-xl border-2 border-[var(--company-border)] px-4 text-base font-semibold">{label}</Link>
              ))}
            </nav>
          )}
          <form onSubmit={submitHeader} className="order-last ml-auto flex min-w-0 w-full max-w-2xl sm:order-none items-center rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] p-1.5 shadow-sm">
            <Search className="ml-3 text-muted-foreground" size={15} />
            <input value={query} onChange={event => setQuery(event.target.value)} aria-label="Research topic" className="min-w-0 flex-1 bg-transparent px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-primary sm:text-sm" placeholder="Ask anything: topic, question or researcher…" />
            <VoiceSearchButton onTranscript={text => setQuery(text)} />
            <button type="submit" className="rounded-lg company-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--company-soft)]">Search</button>
          </form>
          <Link to={workspaceHref} className="hidden min-h-11 shrink-0 items-center rounded-xl bg-[var(--company-soft)] px-4 py-2 text-sm font-semibold text-[var(--company-muted)] sm:inline-flex">{workspaceLabel}</Link>
          <div className="ml-auto flex items-center gap-2 sm:ml-0"><LanguageSelect className="is-compact" /><ThemeToggle /></div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1500px] lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside aria-label="EYLO research navigation" className="hidden border-r border-[var(--company-border)] bg-[var(--company-soft)] px-5 py-8 lg:block">
          <div className="sticky top-[110px]">
            <div className="mb-7 px-3"><BrandLogo brand="eylo" size="nav" /></div>
            <nav className="space-y-1 text-[13px] text-[var(--company-muted)]">
              <button type="button" onClick={() => navigatePanel('discover')} aria-current={activePanel === 'discover' ? 'page' : undefined} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left ${activePanel === 'discover' ? 'bg-[var(--company-soft)] font-semibold text-[var(--company-muted)]' : 'hover:bg-[var(--company-soft)]'}`}><Search size={17}/> Discover</button>
              <button type="button" onClick={() => navigatePanel('papers')} aria-current={activePanel === 'papers' ? 'page' : undefined} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left ${activePanel === 'papers' ? 'bg-[var(--company-soft)] font-semibold text-[var(--company-muted)]' : 'hover:bg-[var(--company-soft)]'}`}><BookOpen size={17}/> Papers</button>
              <Link to={canvasHref} className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-[var(--company-soft)]"><PanelsTopLeft size={17}/> Research Canvas</Link>
              <Link to="/academics" className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-[var(--company-soft)]"><Users size={17}/> Academics</Link>
              <Link to="/find-phd" className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-[var(--company-soft)]"><GraduationCap size={17}/> Find a PhD</Link>
            </nav>
            <div className="mt-7 border-t border-[var(--company-border)] pt-5 text-[13px] text-[var(--company-muted)]">
              <button type="button" onClick={() => navigatePanel('saved')} aria-current={activePanel === 'saved' ? 'page' : undefined} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left ${activePanel === 'saved' ? 'bg-[var(--company-soft)] font-semibold text-[var(--company-muted)]' : 'hover:bg-[var(--company-soft)]'}`}><Bookmark size={17}/> Saved <span className="ml-auto text-[11px]">{savedPapers.length || ''}</span></button>
              <button type="button" onClick={() => navigatePanel('history')} aria-current={activePanel === 'history' ? 'page' : undefined} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left ${activePanel === 'history' ? 'bg-[var(--company-soft)] font-semibold text-[var(--company-muted)]' : 'hover:bg-[var(--company-soft)]'}`}><Clock3 size={17}/> History</button>
            </div>
          </div>
        </aside>
        <div id="papers" className="min-w-0 px-4 py-6 sm:px-8 sm:py-10 lg:px-10">
        <div className="mb-4 sm:hidden"><Link to={workspaceHref} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2 text-sm font-semibold text-primary">{workspaceLabel}<ArrowRight size={16} aria-hidden="true" /></Link></div>
        <div className="mb-5 flex flex-wrap gap-2 text-xs lg:hidden" aria-label="Research sections">
          {['discover', 'papers', 'saved', 'history'].map(panel => <button key={panel} type="button" onClick={() => navigatePanel(panel)} aria-pressed={activePanel === panel} className={`rounded-full border px-4 py-2.5 capitalize ${activePanel === panel ? 'border-[var(--company-border)] bg-[var(--company-soft)] font-semibold text-[var(--company-muted)]' : 'border-[var(--company-border)] bg-[var(--company-surface)] text-[var(--company-muted)]'}`}>{panel}</button>)}
          <Link to={canvasHref} className="rounded-full border border-[var(--company-border)] px-4 py-2.5">Research Canvas</Link>
          <Link to="/academics" className="rounded-full border border-[var(--company-border)] px-4 py-2.5">Academics</Link>
          <Link to="/find-phd" className="rounded-full border border-[var(--company-border)] px-4 py-2.5">Find a PhD</Link>
        </div>
        <div id="main-content" tabIndex={-1} className="scroll-mt-24">
        {libraryOwnerId && <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--company-border)] p-3 text-sm"><span>Save evidence to your account Library, then link it to a project.</span><Link to="/library" className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4">Open Library <ArrowRight size={14} aria-hidden="true" /></Link></div>}
        {activePanel === 'saved' && <section aria-label="Saved papers" className="mx-auto max-w-5xl pb-12">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><div><p className="text-[11px] font-bold uppercase tracking-[.18em] text-[var(--company-muted)]">Your browser library</p><h1 className="mt-2 text-3xl font-bold tracking-tight">Saved papers</h1><p className="mt-2 text-sm text-[var(--company-muted)]">{authStatus === 'authenticated' ? 'Older browser bookmarks for this account are separate from your Library. New research results can be saved directly to your Library.' : 'Guest saves last for this browser tab only. If you create an account with them, this browser keeps them for one day so you can save them.'}</p></div>{savedPapers.length > 0 && <button type="button" onClick={() => { if (!scope) return; if (writeDiscoveryBrowserList(scope, 'saved', [], browserStores())) setSavedState({ scopeKey, values: [] }); }} className="inline-flex items-center gap-2 rounded-xl border border-[var(--company-border)] px-3 py-2 text-xs font-medium"><Trash2 size={14}/> Clear saved</button>}</div>
          {savedPapers.length ? <div className="grid gap-4 lg:grid-cols-2">{savedPapers.map(paper => <PaperCard key={paper.url || paper.id || paper.title} paper={paper} saved onToggleSave={scope ? toggleSavedPaper : undefined}/>)}</div> : <EmptyState>{libraryOwnerId ? 'No browser bookmarks. Open your Library to see account-saved evidence.' : 'Bookmark a paper from your research results to see it here.'}</EmptyState>}
        </section>}
        {activePanel === 'history' && <section aria-label="Search history" className="mx-auto max-w-5xl pb-12">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><div><p className="text-[11px] font-bold uppercase tracking-[.18em] text-[var(--company-muted)]">Your browser history</p><h1 className="mt-2 text-3xl font-bold tracking-tight">Recent searches</h1><p className="mt-2 text-sm text-[var(--company-muted)]">{authStatus === 'authenticated' ? 'Account-specific searches on this browser only. You can clear them any time.' : 'Guest searches last for this browser tab only. You can clear them any time.'}</p></div>{searchHistory.length > 0 && <button type="button" onClick={() => { if (!scope) return; if (writeDiscoveryBrowserList(scope, 'history', [], browserStores())) setHistoryState({ scopeKey, values: [] }); }} className="inline-flex items-center gap-2 rounded-xl border border-[var(--company-border)] px-3 py-2 text-xs font-medium"><Trash2 size={14}/> Clear history</button>}</div>
          {searchHistory.length ? <div className="divide-y divide-[#E5EBF0] rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)]">{searchHistory.map(item => <button type="button" key={item.query} onClick={() => { setActivePanel('discover'); setParams({ q: item.query, level, goal, recency }); }} className="flex w-full items-center gap-3 p-4 text-left hover:bg-[var(--company-soft)]"><Clock3 className="shrink-0 text-[var(--company-muted)]" size={17}/><span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--company-muted)]">{item.query}</span><ArrowRight size={16} className="text-[var(--company-muted)]"/></button>)}</div> : <EmptyState>Search a topic to build your history on this device.</EmptyState>}
        </section>}
        {(activePanel === 'discover' || activePanel === 'papers') && <div>
        {!initialQuery && (
          <section className="premium-public-search mx-auto max-w-5xl py-8 text-center sm:py-12">
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-primary">Evidence discovery</p>
            <h1 className="mx-auto mt-3 max-w-4xl text-3xl font-bold leading-tight tracking-[-.055em] text-[var(--company-ink)] sm:text-5xl">Find evidence for a question.</h1>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">Every result opens its original record.</p>
            <div className="premium-public-search-form mx-auto mt-6 max-w-5xl text-left focus-within:border-primary/50"><GuidedSearch onSearch={runGuidedSearch} /></div>
            <EvidenceJourneyNav current="Find evidence" className="mt-6 text-left" />
            <div className="mx-auto mt-5 grid max-w-5xl gap-3 text-left sm:grid-cols-3" aria-label="EYLO academic search tools">
              <Link to="/search" className="min-w-0 rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-5 transition-colors hover:border-primary/40 hover:bg-[var(--company-tint)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none">
                <BookOpen className="mb-3 text-primary" size={22} /><span className="block text-base font-bold">Papers</span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">Find source-linked publications and export citations.</span>
              </Link>
              <Link to="/academics" className="min-w-0 rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-5 transition-colors hover:border-primary/40 hover:bg-[var(--company-tint)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none">
                <Users className="mb-3 text-primary" size={22} /><span className="block text-base font-bold">Academics</span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">Explore researchers and verified scholarly profiles.</span>
              </Link>
              <Link to="/find-phd" className="min-w-0 rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-5 transition-colors hover:border-primary/40 hover:bg-[var(--company-tint)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none">
                <GraduationCap className="mb-3 text-primary" size={22} /><span className="block text-base font-bold">Find a PhD</span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">Discover doctoral roles and check original listings.</span>
              </Link>
            </div>
            <div className="mx-auto mt-5 flex max-w-3xl flex-wrap items-center justify-center gap-2" aria-label="Example research searches">
              <span className="text-xs text-muted-foreground">Try an example:</span>
              {[
                'Climate change adaptation',
                'Public health interventions',
                'Machine learning interpretability',
              ].map(example => (
                <button key={example} type="button" onClick={() => setParams({ q: example })}
                  className="min-h-11 rounded-full border border-border bg-card px-3 py-2 text-xs text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary motion-reduce:transition-none">
                  {example}
                </button>
              ))}
            </div>
            <div className="mx-auto mt-6 flex justify-center"><Link to="/find-researchers" className="inline-flex items-center gap-2 rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] px-5 py-3 text-sm font-semibold text-[var(--company-muted)]">Find researchers & professors <ArrowRight size={15}/></Link></div>
            <p className="mx-auto mt-4 max-w-xl text-xs text-muted-foreground">
              Search any academic subject by typing or speaking. Results depend on verified scholarly indexes; refine filters whenever needed.
            </p>
          </section>
        )}

        {initialQuery && (
          <div className="mx-auto mb-5 flex max-w-5xl justify-end">
            <button type="button" onClick={() => setShowRefinement(open => !open)}
              aria-expanded={showRefinement} aria-controls={showRefinement ? "public-discovery-refinement" : undefined}
              className="rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground hover:border-primary/40">
              {showRefinement ? 'Close research scope' : 'Refine research scope'}
            </button>
          </div>
        )}

        {initialQuery && showRefinement && (
          <section id="public-discovery-refinement" className="mx-auto max-w-5xl py-8 sm:py-14">
            <div className="mb-7 max-w-3xl">
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-primary">{initialQuery}</p>
              <h1 className="mt-2 font-serif text-3xl font-normal tracking-tight sm:text-5xl">Refine your research question.</h1>
            </div>
            <GuidedSearch initialTopic={initialQuery} initialRefine onSearch={runGuidedSearch} />
          </section>
        )}

        {loading && (
          <div role="status" aria-live="polite" className="flex min-h-[480px] flex-col items-center justify-center text-center">
            <div className="relative mb-6 grid h-20 w-20 place-items-center rounded-3xl bg-primary text-primary-foreground shadow-2xl shadow-primary/20"><Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" size={28} /></div>
            <p className="font-semibold">Searching and organizing scholarly indexes…</p>
            <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">Records from OpenAlex, arXiv, Europe PMC, Crossref and Semantic Scholar are being retrieved, deduplicated and organized for your level.</p>
          </div>
        )}

        {!loading && refined && unavailableSources.length > 0 && availableSources.length > 0 && (
          <div role="status" className="mb-6 flex flex-col gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-4 text-sm text-amber-900 dark:text-amber-100 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle size={17} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
              <p className="leading-6">
                <strong>Partial live retrieval.</strong> {availablePaperIndexCount} of {PAPER_INDEX_SOURCE_IDS.length} scholarly paper indexes are available.
                {' '}{unavailableSources.map(formatUnavailableSource).join('; ')}.
              </p>
            </div>
            <button type="button" disabled={paging || retrying} onClick={() => { retryMissing.current = true; setAttempt(value => value + 1); }}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-700/40 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-300/20 dark:text-amber-100">
              <RefreshCw size={13} aria-hidden="true" /> {retrying ? 'Retrying missing sources…' : 'Retry missing sources'}
            </button>
          </div>
        )}

        {!loading && error && (
          <EmptyState>
            <AlertTriangle className="mx-auto mb-3 text-amber-400" size={22} aria-hidden="true" />
            <p className="mx-auto max-w-xl leading-6">{error}</p>
            <button type="button" disabled={retrying} onClick={() => setAttempt(value => value + 1)}
              className="mt-5 inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-semibold text-foreground hover:border-primary/40">
              <RefreshCw size={13} aria-hidden="true" /> Retry live retrieval
            </button>
          </EmptyState>
        )}

        {!loading && !error && refined && (
          <div className="space-y-8 sm:space-y-12">
            <section className="premium-public-results-banner relative overflow-hidden rounded-[1.5rem] border border-[var(--company-border)] bg-[var(--company-soft)] p-4 sm:p-6">
              <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[var(--company-soft)]/50 blur-3xl" />
              <div className="relative">
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[var(--company-muted)]"><ShieldCheck size={12} /> Source-linked discovery results</div>
                <h1 className="mt-2 break-words text-2xl font-bold tracking-tight sm:text-4xl">{initialQuery}</h1>
                {searchedAs && <p lang="el" translate="no" className="mt-2 text-sm text-[var(--company-muted)]">Οι βάσεις είναι κυρίως στα αγγλικά. Αναζητήθηκε ως: <strong>{searchedAs}</strong></p>}
                <p className="mt-4 text-xs text-[var(--company-muted)]">{level} · {goal} · {recency.replace('_', ' ')}</p>
                <div className="mt-3 flex flex-wrap gap-2">{sourceIndexes.map(source => <span key={source} className="rounded-full border border-[var(--company-border)] bg-[var(--company-surface)] px-3 py-1.5 text-[10px] text-[var(--company-muted)]">{source}</span>)}</div>
                <p className="mt-4 rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] px-4 py-3 text-xs leading-6 text-[var(--company-muted)]">{data.papers.length} deduplicated papers · {data.researchers.length} researchers · {data.institutions.length} institutions</p>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Link
                    to={`/workspace/literature-search?${new URLSearchParams({ q: initialQuery, level, goal, recency }).toString()}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] px-4 py-3 text-sm font-semibold text-[var(--company-muted)]"
                  >
                    Continue topic with EYRA <ArrowRight size={14} />
                  </Link>
                  <span className="max-w-md text-xs leading-5 text-[var(--company-muted)]">EYRA reruns retrieval for this topic and adds optional AI analysis. EYLO evidence remains accessible even if AI is unavailable.</span>
                </div>
                <p className="mt-3 max-w-3xl text-xs leading-5 text-[var(--company-muted)]">Bibliographic records come from external indexes. EYLO does not independently verify peer review, claims, findings, or publication quality. Open the original source before relying on a result.</p>
                {data.papers.length > 0 && (
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button type="button" onClick={() => exportCitations('bib')} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] px-3 py-2 text-xs font-semibold text-[var(--company-muted)] hover:bg-[var(--company-soft)]"><Download size={14} /> Export BibTeX</button>
                    <button type="button" onClick={() => exportCitations('ris')} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] px-3 py-2 text-xs font-semibold text-[var(--company-muted)] hover:bg-[var(--company-soft)]"><Download size={14} /> Export RIS</button>
                    <span className="text-xs leading-5 text-[var(--company-muted)]">Metadata only. Check author names, publication details and DOI against the source before citing.</span>
                  </div>
                )}
              </div>
            </section>

            <EvidenceTable papers={data.papers} query={searchedAs || initialQuery} />

            <section id="researchers" className="scroll-mt-24">
              <div className="mb-5"><p className="text-[10px] font-bold uppercase tracking-wider text-primary">People behind the evidence</p><h2 className="mt-1 font-heading text-2xl font-bold">Researchers</h2><p className="mt-2 text-sm text-muted-foreground">Profiles come from author and topic-matched publication records; this is not an exhaustive directory or a guarantee of expertise, availability or endorsement.</p><Link to={`/find-researchers?q=${encodeURIComponent(initialQuery)}`} className="mt-3 inline-flex text-sm font-semibold text-primary">Explore more researchers <ArrowRight size={13} className="ml-1 mt-1" /></Link></div>
              {data.researchers.length ? <div className="people-grid">{shownPeople.map(researcher => (
                <article key={researcher.id} className="min-w-0 break-words rounded-2xl border border-border bg-card p-5">
                  <ResearcherPhoto person={researcher} />
                  <h3 className="font-heading font-semibold">{researcher.name}</h3><p className="mt-1 text-xs text-muted-foreground">{researcher.institution}</p>
                  <p className="mt-4 text-xs leading-5 text-muted-foreground">{typeof researcher.works_count === 'number' ? `${researcher.works_count.toLocaleString()} works, ${(researcher.citation_count || 0).toLocaleString()} citations` : 'Author of a matching publication'}</p>
                  {researcher.papers?.length > 0 && <ul aria-label={`Papers on this topic by ${researcher.name}`} className="mt-2 space-y-1 text-sm leading-5">{researcher.papers.slice(0, 2).map(paper => <li key={paper.title} translate="no">{/^https?:/.test(paper.url) ? <a href={paper.url} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-4">{paper.title}</a> : paper.title}</li>)}</ul>}
                  <SourceRecordDetails record={researcher} label="View researcher profile" />
                </article>
              ))}</div> : <EmptyState>No researcher profiles found for this phrase.</EmptyState>}
              {shownPeople.length < data.researchers.length && <button type="button" onClick={() => setAllPeople(true)} className="mt-4 min-h-11 rounded-xl border border-border px-5 text-sm font-semibold">Show all {data.researchers.length}</button>}
            </section>

            <PaperGroup ownerId={libraryOwnerId} savedIds={savedIds} onToggleSave={scope && !libraryOwnerId ? toggleSavedPaper : undefined} eyebrow="Your entry point" title="Start here" description="Selected as an intelligible entry path for your level; survey and overview records are preferred when available." papers={groups.start} />
            <PaperGroup ownerId={libraryOwnerId} savedIds={savedIds} onToggleSave={scope && !libraryOwnerId ? toggleSavedPaper : undefined} eyebrow="Frontier scan" title="What is new now" description="Recent records are kept separate so you can see current directions without losing the field's foundations." papers={groups.latest} />
            <PaperGroup ownerId={libraryOwnerId} savedIds={savedIds} onToggleSave={scope && !libraryOwnerId ? toggleSavedPaper : undefined} eyebrow="Context that matters" title="Foundational & survey work" description="Highly cited or broad synthesis papers for terminology, historical context, and established methods." papers={groups.foundational} />
            <PaperGroup ownerId={libraryOwnerId} savedIds={savedIds} onToggleSave={scope && !libraryOwnerId ? toggleSavedPaper : undefined} eyebrow="Broaden the map" title="More relevant evidence" description="Additional deduplicated records from across the connected scholarly indexes." papers={groups.relevant} />
            {pageNotice && <p role="status" className="text-sm text-muted-foreground">{pageNotice}</p>}
            {data.papers.length > 0 && paperPage <= 200 && <button type="button" disabled={paging || retrying} onClick={loadMorePapers} className="rounded-xl border border-border px-5 py-3 text-sm font-semibold">{paging ? 'Loading papers…' : 'Load more papers'}</button>}
            {paperPage > 200 && <p className="text-sm text-muted-foreground">Search page limit reached. Refine the topic for further records.</p>}

            <section>
              <div className="mb-5"><p className="text-[10px] font-bold uppercase tracking-wider text-primary">Research ecosystem</p><h2 className="mt-1 font-heading text-2xl font-bold">Institutions</h2></div>
              {data.institutions.length ? <div className="grid gap-4 md:grid-cols-3">{data.institutions.map(institution => (
                <article key={institution.id} className="min-w-0 break-words rounded-2xl border border-border bg-card p-6">
                  <div className="institution-photo"><CampusPhoto name={institution.name} ror={institution.ror} imageUrl={institution.image_url} /></div><h3 className="font-heading font-semibold">{institution.name}</h3><p className="mt-2 text-xs text-muted-foreground">{institution.country || 'International'} · {typeof institution.works_count === 'number' ? `${institution.works_count.toLocaleString()} works` : `${institution.matching_works} of the papers found`}</p><SourceRecordDetails record={institution} label="View institution details" />
                </article>
              ))}</div> : <EmptyState>No institutions found for this phrase.</EmptyState>}
            </section>

            <section className="rounded-[2rem] company-primary p-8 text-white sm:p-12">
              <div className="max-w-2xl"><BookOpen className="mb-5" size={26} /><h2 className="font-heading text-3xl font-bold">Keep the path, not just the links.</h2><p className="mt-3 text-sm leading-6 text-white/80">Create an EYLO workspace to save evidence, compare researchers, build milestones, and ask EYRA follow-up questions with the same context.</p><Link to={workspaceHref} className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-2xl bg-[var(--company-surface)] px-5 py-3 text-sm font-semibold text-slate-950">{authStatus === 'authenticated' ? 'Create research project' : 'Create free project'} <ArrowRight size={14} aria-hidden="true" /></Link></div>
            </section>
          </div>
        )}
        </div>}
        </div>
        </div>
      </div>
      {guestPicks > 0 && <aside aria-label="Papers you picked" className="sticky bottom-0 z-40 border-t border-[var(--company-border)] bg-[var(--company-surface)] px-4 py-3 shadow-lg">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <p role="status" className="flex-1 text-sm font-semibold">{guestPicks === 1 ? '1 paper picked' : `${guestPicks} papers picked`}</p>
            <Link to="/login?from=%2Fhome" onClick={keepGuestPicks} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">I have an account</Link>
            <Link to="/register?from=%2Fhome" onClick={keepGuestPicks} className="company-primary inline-flex min-h-11 w-full items-center justify-center rounded-xl px-5 text-sm font-semibold text-white sm:w-auto">Keep them with a free account</Link>
        </div>
      </aside>}
    </main>
  );
}

// Keep anonymous /search as the public discovery surface. Once the session is
// known, the same shareable URL becomes the user's unified private search.
export default function PublicDiscovery() {
  const { status } = useAuth();
  if (status === 'authenticated') return <UniversalSearch />;
  return <PublicDiscoveryContent />;
}
