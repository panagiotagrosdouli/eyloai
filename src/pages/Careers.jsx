import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Briefcase, ExternalLink, FileText, Loader2, MapPin, Plus, Search, ShieldCheck, Upload, X } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { createCareerGoalRecord } from '@/lib/career-plan.mjs';
import { extractCvText } from '@/lib/cv-extraction';
import { phdSourceLinks } from '@/lib/phd-search-links.mjs';
import { broaderCareerSearchTerm, combineCareerSearchResults, cvSearchTerms, loadGeneralCareerListings, rankCareers, searchCareers } from '@/lib/careers-api';

const TOPICS = ['PhD climate research', 'postdoctoral AI', 'public health research'];

export default function Careers() {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  // Keep the PhD entry context as the person refines a topic or adds CV terms.
  // This route is intentionally usable even when live EURAXESS ingestion fails.
  const [phdEntry] = useState(() => /\b(?:ph\.?d\.?|doctoral|doctorate)\b/i.test(params.get('q') || ''));
  const [items, setItems] = useState([]);
  const [sourceUrl, setSourceUrl] = useState('');
  const [retrievedAt, setRetrievedAt] = useState('');
  const [remotiveSnapshotAt, setRemotiveSnapshotAt] = useState('');
  const [cvText, setCvText] = useState('');
  const [cvName, setCvName] = useState('');
  const [cvError, setCvError] = useState('');
  const [consentTerms, setConsentTerms] = useState([]);
  const [consentOpen, setConsentOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sourceNotice, setSourceNotice] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [resultPage, setResultPage] = useState(0);
  const [searchedQuery, setSearchedQuery] = useState('');
  const [sourceQuery, setSourceQuery] = useState('');
  const [country, setCountry] = useState('');
  const { user } = useAuth();
  const [careerGoalTitle, setCareerGoalTitle] = useState('');
  const [careerGoals, setCareerGoals] = useState([]);
  const [careerGoalsLoading, setCareerGoalsLoading] = useState(false);
  const [careerGoalError, setCareerGoalError] = useState('');
  const [careerGoalNotice, setCareerGoalNotice] = useState('');
  const activeSearch = useRef(null);
  const countries = useMemo(() => [...new Set(items.map(item => item.country).filter(Boolean))].sort(), [items]);
  const showPhdSources = phdEntry || /\b(?:ph\.?d\.?|doctoral|doctorate)\b/i.test(query);
  const phdLinks = useMemo(() => phdSourceLinks(query || searchedQuery), [query, searchedQuery]);

  const rankedItems = useMemo(() => rankCareers(items.filter(item => !country || item.country === country), cvText, searchedQuery), [items, cvText, searchedQuery, country]);

  const runSearch = async (term, page = 0) => {
    const clean = String(term || '').trim();
    if (clean.length < 2) {
      setError('Add a research area, skill or role to search.');
      return;
    }
    activeSearch.current?.abort();
    const controller = new AbortController();
    activeSearch.current = controller;
    const signal = controller.signal;
    setQuery(clean);
    setSearchedQuery(clean);
    if (!page) { setItems([]); setCountry(''); setHasMore(false); }
    setParams({ q: clean }, { replace: true });
    setLoading(true);
    setError('');
    setSourceNotice('');
    const [initialResearchResult, generalResult] = await Promise.allSettled([
      searchCareers(page ? sourceQuery : clean, page, signal),
      loadGeneralCareerListings(signal),
    ]);
    if (signal.aborted) return;
    let research = initialResearchResult.status === 'fulfilled' ? initialResearchResult.value : null;
    const general = generalResult.status === 'fulfilled' ? generalResult.value : null;
    let results = combineCareerSearchResults(research?.items, general?.items, clean);
    let broadenedTerm = '';
    if (!page && !results.length && research) {
      broadenedTerm = broaderCareerSearchTerm(clean);
      if (broadenedTerm) {
        try {
          research = await searchCareers(broadenedTerm, page, signal);
          results = combineCareerSearchResults(research.items, general?.items, clean);
        } catch {
          // Preserve the initial result set and let the ordinary source/error state explain the fallback failure.
          broadenedTerm = '';
        }
      }
    }
    if (signal.aborted) return;
    setItems(previous => page ? combineCareerSearchResults(previous, results, clean) : results);
    if (!page) setSourceQuery(broadenedTerm || clean);
    setResultPage(page);
    setHasMore(Boolean(research?.has_more) && page < 99);
    setSourceUrl(research?.source_url || '');
    setRetrievedAt([research?.retrieved_at, general?.retrieved_at].filter(Boolean).sort().at(-1) || '');
    setRemotiveSnapshotAt(general?.remotive_snapshot_retrieved_at || '');
    const unavailableSources = [];
    const notices = [];
    if (broadenedTerm) notices.push(`EURAXESS used a broader source search for “${broadenedTerm}”; role and topic terms are matched locally.`);
    if (initialResearchResult.status === 'rejected') unavailableSources.push('EURAXESS');
    if (generalResult.status === 'rejected') unavailableSources.push('general listings');
    else if (general?.failed_sources?.length) unavailableSources.push(...general.failed_sources);
    if (unavailableSources.length) {
      notices.push('Some sources are temporarily unavailable (' + unavailableSources.join(', ') + '). Search coverage is incomplete. Retry or check the original source.');
    }
    if (general?.remotive_snapshot_retrieved_at && Date.now() - Date.parse(general.remotive_snapshot_retrieved_at) > 48 * 60 * 60 * 1000) {
      notices.push('The Remotive snapshot is over 48 hours old. Availability must be checked on the original posting.');
    }
    setSourceNotice(notices.join(' '));
    if (initialResearchResult.status === 'rejected' && generalResult.status === 'rejected') {
      setError('Career listings are temporarily unavailable. Please retry.');
    } else if (!results.length && !page) {
      setError(unavailableSources.length
        ? 'No matching roles in the available listings. Unavailable sources could not be evaluated.'
        : 'No roles matched in the retrieved listings. Try a broader topic or another results page.');
    }
    setLoading(false);
  };

  useEffect(() => () => activeSearch.current?.abort(), []);

  useEffect(() => {
    let active = true;
    setCareerGoals([]);
    setCareerGoalError('');
    if (!user?.id) return () => { active = false; };
    setCareerGoalsLoading(true);
    base44.entities.LifeGoal.filter({ area: 'work' }, '-updated_date', 100)
      .then(goals => { if (active) setCareerGoals(goals); })
      .catch(() => { if (active) setCareerGoalError('Your career goals could not be loaded. Retry after checking your connection.'); })
      .finally(() => { if (active) setCareerGoalsLoading(false); });
    return () => { active = false; };
  }, [user?.id]);

  const saveCareerGoal = async event => {
    event.preventDefault();
    if (!user?.id) return;
    setCareerGoalError('');
    setCareerGoalNotice('');
    try {
      const goal = createCareerGoalRecord(careerGoalTitle);
      const saved = await base44.entities.LifeGoal.create(goal);
      setCareerGoals(current => [saved, ...current]);
      setCareerGoalTitle('');
      setCareerGoalNotice('Career goal saved. Add milestones to track your next steps.');
    } catch (error) {
      setCareerGoalError(error?.message || 'The career goal could not be saved.');
    }
  };

  useEffect(() => {
    const initial = params.get('q');
    if (initial && initial.length >= 2) runSearch(initial);
  }, []);

  const handleCvFile = async file => {
    setCvError('');
    setCvText('');
    setCvName('');
    if (!file) return;
    try {
      const text = await extractCvText(file);
      if (!text.trim()) throw new Error('This CV file does not contain readable text.');
      setCvText(text.slice(0, 120000));
      setCvName(file.name);
    } catch (readError) {
      setCvError(readError?.message || 'Could not read this CV.');
    }
  };

  const startCvMatch = () => {
    const terms = cvSearchTerms(cvText);
    if (!terms.length) {
      setCvError('Add a text or Markdown CV with research skills and topics before matching.');
      return;
    }
    setConsentTerms(terms);
    setConsentOpen(true);
  };

  const confirmCvMatch = () => {
    setConsentOpen(false);
    runSearch(consentTerms.join(' '));
  };

  return (
    <main className="eylo-page max-w-7xl">
      {user?.id && (
        <section className="mb-6 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby="career-plan-title">
          <div className="mb-4">
            <p className="eylo-eyebrow">Career plan</p>
            <h2 id="career-plan-title" className="mt-1 text-lg font-semibold text-foreground">Track a career or portfolio goal</h2>
            <p className="mt-1 text-sm text-muted-foreground">Goals stay in your private workspace. Add dated milestones in Life Goals to track progress.</p>
          </div>
          <form onSubmit={saveCareerGoal} className="flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="career-goal-title">Career or portfolio goal</label>
            <input id="career-goal-title" value={careerGoalTitle} onChange={event => setCareerGoalTitle(event.target.value)} maxLength={160} minLength={5} required placeholder="For example, prepare a postdoctoral application" className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground" />
            <button type="submit" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"><Plus size={15} aria-hidden="true" /> Save goal</button>
          </form>
          {careerGoalError && <p role="alert" className="mt-3 text-sm text-destructive">{careerGoalError}</p>}
          {careerGoalNotice && <p role="status" className="mt-3 text-sm text-muted-foreground">{careerGoalNotice}</p>}
          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Saved career goals</h3>
            {careerGoalsLoading ? <p role="status" className="mt-2 text-sm text-muted-foreground">Loading your goals…</p>
              : careerGoals.length ? <ul className="mt-2 divide-y divide-border rounded-xl border border-border px-3">
                {careerGoals.map(goal => <li key={goal.id}><Link to={'/life/goals?focus=' + encodeURIComponent(goal.id)} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm font-medium text-foreground hover:text-primary"><span className="truncate">{goal.title}</span><span className="shrink-0 text-xs text-muted-foreground">{goal.status || 'active'} · {goal.milestones?.filter(item => item.completed).length || 0}/{goal.milestones?.length || 0} milestones</span></Link></li>)}
              </ul> : careerGoalError ? null : <p className="mt-2 text-sm text-muted-foreground">No career goals saved yet.</p>}
          </div>
        </section>
      )}
      <section className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-sm">
        <div className="grid gap-8 p-6 sm:p-9 lg:grid-cols-[0.9fr_1.1fr] lg:items-end">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-primary">
              <Briefcase size={13} aria-hidden="true" /> Research careers
            </p>
            <h1 className="mt-5 max-w-2xl font-serif text-4xl leading-tight tracking-tight text-foreground sm:text-5xl">Your next role, connected to your research.</h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">Search research roles on EURAXESS, general roles in Europe and the UK, and remote jobs listed globally on Remotive. Location restrictions apply. CV matching stays in your browser; review every original posting.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {TOPICS.map(topic => <button key={topic} type="button" onClick={() => runSearch(topic)} className="min-h-10 rounded-full border border-border bg-background px-3 text-xs font-medium text-foreground transition hover:border-primary/40">{topic}</button>)}
          </div>
        </div>
        <form onSubmit={event => { event.preventDefault(); runSearch(query); }} className="border-t border-border bg-muted/30 p-4 sm:p-6">
          <label htmlFor="career-query" className="sr-only">Research field or role</label>
          <div className="mx-auto flex max-w-4xl items-center gap-2 rounded-xl border border-border bg-background p-2 shadow-sm focus-within:ring-2 focus-within:ring-ring">
            <Search size={18} className="ml-2 shrink-0 text-muted-foreground" aria-hidden="true" />
            <input id="career-query" value={query} onChange={event => setQuery(event.target.value)} placeholder="e.g. climate adaptation, machine learning, PhD supervisor" className="min-w-0 flex-1 bg-transparent px-2 py-3 text-sm outline-none placeholder:text-muted-foreground" />
            <button type="submit" aria-label="Search roles" disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">{loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}<span className="hidden sm:inline">Search roles</span></button>
          </div>
          <div className="mx-auto mt-2 flex max-w-4xl flex-wrap items-center justify-between gap-3 text-[11px] text-muted-foreground">
            <span>Search terms go to EURAXESS · job feeds are matched locally</span> <span aria-hidden="true">·</span> <a href="https://www.arbeitnow.com/" target="_blank" rel="noreferrer" className="hover:underline">Europe/UK listings by Arbeitnow</a> <span aria-hidden="true">·</span> <a href="https://remotive.com/remote-jobs/api" target="_blank" rel="noreferrer" className="hover:underline">Remote listings by Remotive</a>
            {sourceUrl && <a href={sourceUrl} target="_blank" rel="noreferrer" className="hover:underline">Source search <ExternalLink size={11} className="inline" /></a>}
            <p className="basis-full text-[10px] leading-5">Remotive listings can be delayed by the provider and EYLO refreshes the snapshot daily.{remotiveSnapshotAt ? ' Snapshot refreshed ' + new Date(remotiveSnapshotAt).toLocaleString() + '.' : ''}</p>
          </div>
        </form>
      </section>

      {showPhdSources && (
        <section aria-label="Find a PhD at original sources" className="mt-6 rounded-2xl border border-primary/20 bg-card p-5 sm:p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">EYLO · Find a PhD</p>
          <h2 className="mt-2 text-lg font-semibold text-foreground">Search doctoral opportunities at their source</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            These direct searches remain available even when EYLO cannot retrieve EURAXESS listings.
            Results open on the provider website, not inside EYLO. Check each project's
            funding, application deadline, entry requirements and current availability there.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a href={phdLinks.findaphd} target="_blank" rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
              {phdLinks.keywords ? `Search FindAPhD: ${phdLinks.keywords}` : 'Browse FindAPhD projects'}
              <ExternalLink size={14} aria-hidden="true" />
            </a>
            <a href={phdLinks.euraxess} target="_blank" rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-semibold text-foreground">
              Open EURAXESS job search <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">FindAPhD uses the topic above as search keywords; enter or change the research subject to update the link.</p>
        </section>
      )}

      <section className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]" aria-label="Career results">
        <div className="space-y-4">
          {sourceNotice && <div role="status" className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">{sourceNotice}</div>}
          {error && <div role="status" className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">{error}</div>}
          {!loading && (error || sourceNotice) && <button type="button" onClick={() => runSearch(searchedQuery)} className="min-h-10 rounded-lg border border-border px-4 text-sm">Retry search</button>}
          {!loading && (error || sourceNotice) && showPhdSources && (
            <div role="status" className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
              EYLO could not verify all doctoral listings. Use the source-first PhD searches above to check current opportunities directly.
            </div>
          )}
          {countries.length > 1 && <label className="block text-sm">Listing location<select aria-label="Listing location" value={country} onChange={event => setCountry(event.target.value)} className="ml-2 max-w-full rounded-lg border border-border bg-background p-2"><option value="">All retrieved locations</option>{countries.map(value => <option key={value} value={value}>{value}</option>)}</select></label>}
          {loading && <div role="status" className="flex items-center gap-3 rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" />Searching EURAXESS and loading Europe/UK and remote listings…</div>}
          {!loading && !error && items.length > 0 && <p className="text-xs text-muted-foreground">{rankedItems.length} matching research, Europe/UK and remote roles · {retrievedAt ? 'updated ' + new Date(retrievedAt).toLocaleString() : 'current source records'} · sorted by {cvText ? 'CV overlap' : 'search relevance'}</p>}
          {!loading && rankedItems.map(item => (
            <article key={item.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-primary">{item.source}</span>
                  {item.country && <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground"><MapPin size={11} />{item.country}</span>}
                </div>
                {item.deadline && <span className="rounded-full border border-border px-2.5 py-1 text-[10px] text-muted-foreground">Deadline {item.deadline}</span>}
              </div>
              {item.published_at && <p className="mt-2 text-xs text-muted-foreground">Published {item.published_at.slice(0, 10)}</p>}
              <h2 className="mt-3 font-serif text-xl leading-7 text-foreground">{item.title}</h2>
              {item.organization && <p className="mt-1 text-sm font-medium text-muted-foreground">{item.organization}</p>}
              {item.description && <p className="mt-3 line-clamp-4 text-sm leading-6 text-muted-foreground">{item.description}</p>}
              {item.match_terms?.length > 0 && <p className="mt-3 text-xs text-muted-foreground"><strong className="text-foreground">CV overlap:</strong> {item.match_terms.join(' · ')}</p>}
              {cvText && !item.match_terms?.length && <p className="mt-3 text-xs text-muted-foreground">No direct keyword overlap found in the listing text.</p>}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <span className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground"><ShieldCheck size={12} />Original record · inspect eligibility at source</span>
                <a href={item.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground">Open original listing <ExternalLink size={12} /></a>
              </div>
            </article>
          ))}
          {!loading && hasMore && <button type="button" onClick={() => runSearch(searchedQuery, resultPage + 1)} className="min-h-11 rounded-lg border border-border px-4 text-sm font-semibold">Load more EURAXESS results</button>}
          {!loading && !error && items.length === 0 && <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center"><Briefcase size={24} className="mx-auto text-muted-foreground" /><h2 className="mt-3 text-lg font-semibold text-foreground">Find your research role</h2><p className="mt-2 text-sm text-muted-foreground">Search by field, methods, skills, PhD or postdoctoral role.</p></div>}
        </div>

        <aside className="h-fit rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><FileText size={18} /></span><div><h2 className="text-sm font-semibold text-foreground">Match to your CV</h2><p className="text-[11px] text-muted-foreground">Private, browser-side matching</p></div></div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">Your CV stays in this browser. EYLO compares its terms with listings downloaded from EURAXESS, Arbeitnow and Remotive. It never decides eligibility or hiring fit.</p>
          <Link to="/cv-builder" className="mt-3 inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-border px-3 text-xs font-semibold text-primary hover:bg-secondary">Build and export a CV</Link>
          <label className="mt-4 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold text-foreground hover:bg-muted/40"><Upload size={14} />{cvName || 'Choose your CV'}<input className="sr-only" type="file" accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown" onChange={event => handleCvFile(event.target.files?.[0])} /></label>
          {cvError && <p role="alert" className="mt-2 text-xs text-destructive">{cvError}</p>}
          {cvText && <div className="mt-3 rounded-lg border border-border bg-muted/20 p-3"><p className="text-[10px] text-muted-foreground">Ready to match · {Math.min(cvText.length, 120000).toLocaleString()} characters</p><button type="button" onClick={startCvMatch} disabled={loading} className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50">Match roles to my CV <ArrowRight size={14} /></button></div>}
          <p className="mt-3 text-[10px] text-muted-foreground">Supported: PDF, DOCX, TXT and Markdown · up to 5 MB. Scanned PDFs may need OCR.</p>
          <Link to={'/find-researchers' + (query ? '?q=' + encodeURIComponent(query) : '')} className="mt-4 inline-flex min-h-9 items-center gap-2 text-xs font-semibold text-primary hover:underline">Explore potential supervisors <ArrowRight size={13} /></Link>
        </aside>
      </section>

      {consentOpen && <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/50 p-4" role="presentation">
        <section role="dialog" aria-modal="true" aria-labelledby="cv-match-title" className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">Before the search</p><h2 id="cv-match-title" className="mt-2 text-xl font-semibold text-foreground">Use CV keywords to find roles?</h2></div><button type="button" aria-label="Close" onClick={() => setConsentOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted"><X size={16} /></button></div>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">EYLO will send these extracted search terms to EURAXESS. Your CV file and full text stay in this browser. General Europe/UK and Remotive listings are downloaded without your CV terms and matched locally. Remotive listings may be delayed by up to 24 hours by the provider and the snapshot refreshes daily; check each posting’s location restrictions.</p>
          <div className="mt-4 flex flex-wrap gap-2">{consentTerms.map(term => <span key={term} className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">{term}</span>)}</div>
          <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setConsentOpen(false)} className="min-h-10 rounded-lg border border-border px-4 text-sm font-semibold text-foreground">Cancel</button><button type="button" onClick={confirmCvMatch} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">Search EURAXESS + local listings <ArrowRight size={14} /></button></div>
        </section>
      </div>}
    </main>
  );
}
