import { EmployerLogo } from '@/components/discovery/ResearchPhotos';
import GoalMilestoneOverview from '@/components/learning/GoalMilestoneOverview.jsx';
import SourceRecordDetails from '@/components/discovery/SourceRecordDetails';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { searchOpenAlexAuthors, searchResearchPeopleByPublications } from '@/lib/eyra-api';
import { ArrowRight, Briefcase, ExternalLink, FileText, Loader2, MapPin, Plus, Search, ShieldCheck, Upload, X } from 'lucide-react';
import { extractCvText } from '@/lib/cv-extraction';
import { phdSourceLinks } from '@/lib/phd-search-links.mjs';
import { broaderCareerSearchTerm, careerSearchQuery, relatedCareerListings, combineCareerSearchResults, cvSearchTerms, filterCareerItemsByRegion, loadGeneralCareerListings, rankCareers, searchCareers } from '@/lib/careers-api';

import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { createCareerGoalRecord, verifiedCareerGoal } from '@/lib/career-plan.mjs';

const TOPICS = ['PhD climate research', 'postdoctoral AI', 'public health research'];
const REVIEW_FLAG_LABELS = {
  applicant_payment: 'The description appears to require an applicant payment. Verify independently before proceeding.',
  salary_description_mismatch: 'The salary field and description may conflict. Check the original listing.',
  location_description_mismatch: 'The title and provider location may conflict. Check the original listing.',
};

export default function Careers() {
  const { user } = useAuth();
  if (!user?.id) return <main className="eylo-page">Sign in to open your private career workspace.</main>;
  return <OwnedCareers key={user.id} user={user} owner={user.id} />;
}

// Public listings have no account identity and cannot load or save private goals.
export function PublicCareerSearch() {
  return <OwnedCareers user={null} owner={null} />;
}

function OwnedCareers({ user, owner }) {
  const careerOwner = useRef(owner);
  careerOwner.current = owner;
  const careerOperation = useRef(null);
  const [careerGoalTitle, setCareerGoalTitle] = useState('');
  const [careerGoals, setCareerGoals] = useState([]);
  const [careerGoalsLoading, setCareerGoalsLoading] = useState(true);
  const [careerSaving, setCareerSaving] = useState(false);
  const [careerGoalError, setCareerGoalError] = useState('');
  const [careerGoalNotice, setCareerGoalNotice] = useState('');
  const [careerReload, setCareerReload] = useState(0);
  useEffect(() => {
    let active = true;
    careerOperation.current = null;
    setCareerSaving(false); setCareerGoalTitle(''); setCareerGoals([]); setCareerGoalError(''); setCareerGoalNotice('');
    setCareerGoalsLoading(Boolean(owner));
    if (owner) base44.entities.LifeGoal.filter({ area: 'work' }, '-updated_date', 100, owner)
      .then(rows => { if (active && careerOwner.current === owner) setCareerGoals(rows.map(row => verifiedCareerGoal(row, owner))); })
      .catch(() => { if (active && careerOwner.current === owner) setCareerGoalError('Career goals could not be loaded.'); })
      .finally(() => { if (active && careerOwner.current === owner) setCareerGoalsLoading(false); });
    return () => { active = false; careerOperation.current = null; };
  }, [owner, careerReload]);
  const saveCareerGoal = async event => {
    event.preventDefault();
    if (!owner || careerOwner.current !== owner || careerOperation.current || careerGoalsLoading) return;
    const operation = {}; careerOperation.current = operation;
    setCareerSaving(true); setCareerGoalError(''); setCareerGoalNotice('');
    try {
      const goal = createCareerGoalRecord(careerGoalTitle);
      const saved = verifiedCareerGoal(await base44.entities.LifeGoal.create(goal, owner), owner, goal.title);
      if (careerOwner.current !== owner || careerOperation.current !== operation) return;
      setCareerGoals(current => [saved, ...current.filter(row => row.id !== saved.id)]);
      setCareerGoalTitle(''); setCareerGoalNotice('Career goal saved. Add milestones in your goal editor.');
    } catch (error) {
      if (careerOwner.current === owner && careerOperation.current === operation) setCareerGoalError(error?.message || 'Save not verified. Reload before retrying.');
    } finally { if (careerOperation.current === operation) { careerOperation.current = null; setCareerSaving(false); } }
  };

  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  // Keep the PhD entry context as the person refines a topic or adds CV terms.
  // This route is intentionally usable even when live EURAXESS ingestion fails.
  const [phdEntry] = useState(() => /\b(?:ph\.?d\.?|doctoral|doctorate)\b/i.test(params.get('q') || ''));
  const [items, setItems] = useState([]);
  const [sourceUrl, setSourceUrl] = useState('');
  const [retrievedAt, setRetrievedAt] = useState('');
  const [remotiveSnapshotAt, setRemotiveSnapshotAt] = useState('');
  const cvReadGeneration = useRef(0);
  const [cvReading, setCvReading] = useState(false);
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
  const [eligibilityRegion, setEligibilityRegion] = useState('');
  const activeSearch = useRef(null);
  const supervisorRequest = useRef(null);
  const [supervisors, setSupervisors] = useState([]);
  const [supervisorStatus, setSupervisorStatus] = useState('');
  const [supervisorLoading, setSupervisorLoading] = useState(false);
  const loadSupervisors = async () => {
    const topic = query.replace(/\b(?:ph\.?d\.?|doctoral|doctorate)\b/gi, ' ').trim();
    if (topic.length < 2) { setSupervisorStatus('Enter a research topic to find potential supervisors.'); return; }
    supervisorRequest.current?.abort();
    const controller = new AbortController();
    supervisorRequest.current = controller;
    setSupervisorLoading(true); setSupervisors([]); setSupervisorStatus('');
    const results = await Promise.allSettled([
      searchOpenAlexAuthors(topic, 8, { throwOnError: true, signal: controller.signal }),
      searchResearchPeopleByPublications(topic, 8, { throwOnError: true, signal: controller.signal }),
    ]);
    if (controller.signal.aborted) return;
    const unique = new Map();
    for (const result of results) if (result.status === 'fulfilled' && Array.isArray(result.value)) for (const person of result.value) if (person?.name) unique.set(person.id || person.profile_url || person.name, person);
    setSupervisors([...unique.values()].slice(0, 8));
    setSupervisorStatus(results.every(result => result.status === 'rejected') ? 'Researcher search is temporarily unavailable. Retry.' : unique.size ? 'Potential matches from scholarly indexes. Supervision availability is not verified.' : 'No matching profiles were returned. Try a different topic.');
    setSupervisorLoading(false);
  };
  useEffect(() => () => supervisorRequest.current?.abort(), []);
  const countries = useMemo(() => [...new Set(items.map(item => item.country).filter(Boolean))].sort(), [items]);
  const showPhdSources = phdEntry || /\b(?:ph\.?d\.?|doctoral|doctorate)\b/i.test(query);
  const phdLinks = useMemo(() => phdSourceLinks(query || searchedQuery), [query, searchedQuery]);

  const rankedItems = useMemo(() => rankCareers(
    filterCareerItemsByRegion(items.filter(item => !item.snapshot_is_stale && (!country || item.country === country)), eligibilityRegion),
    cvText,
    searchedQuery,
  ), [items, cvText, searchedQuery, country, eligibilityRegion]);
  const staleItems = useMemo(() => rankCareers(
    filterCareerItemsByRegion(items.filter(item => item.snapshot_is_stale && (!country || item.country === country)), eligibilityRegion),
    '',
    searchedQuery,
  ), [items, searchedQuery, country, eligibilityRegion]);
  const remotiveSnapshotAgeHours = remotiveSnapshotAt && Number.isFinite(Date.parse(remotiveSnapshotAt))
    ? Math.max(0, Math.floor((Date.now() - Date.parse(remotiveSnapshotAt)) / 3600000))
    : null;

  const runSearch = async (term, page = 0) => {
    const typed = String(term || '').trim();
    const clean = careerSearchQuery(typed);
    if (clean.length < 2) {
      setError('Add a research area, skill or role to search.');
      return;
    }
    activeSearch.current?.abort();
    const controller = new AbortController();
    activeSearch.current = controller;
    const signal = controller.signal;
    setQuery(typed);
    setSearchedQuery(clean);
    if (!page) { setItems([]); setCountry(''); setHasMore(false); }
    setParams({ q: typed }, { replace: true });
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
    let related = false;
    if (!page && !results.length) {
      results = relatedCareerListings([...(research?.items || []), ...(general?.items || [])], clean);
      related = results.length > 0;
    }
    setItems(previous => page ? combineCareerSearchResults(previous, results, clean) : results);
    if (!page) setSourceQuery(broadenedTerm || clean);
    setResultPage(page);
    setHasMore(Boolean(research?.has_more) && page < 99);
    setSourceUrl(research?.source_url || '');
    setRetrievedAt([research?.retrieved_at, general?.retrieved_at].filter(Boolean).sort().at(-1) || '');
    setRemotiveSnapshotAt(general?.remotive_snapshot_retrieved_at || '');
    const unavailableSources = [];
    const notices = [];
    if (related) notices.push(`No listing matches every word of “${clean}”. These share part of it.`);
    if (broadenedTerm) notices.push(`EURAXESS used a broader source search for “${broadenedTerm}”; role and topic terms are matched locally.`);
    if (initialResearchResult.status === 'rejected') unavailableSources.push('EURAXESS');
    if (generalResult.status === 'rejected') unavailableSources.push('general listings');
    else if (general?.failed_sources?.length) unavailableSources.push(...general.failed_sources);
    if (unavailableSources.length) {
      notices.push('Some sources are temporarily unavailable (' + unavailableSources.join(', ') + '). Search coverage is incomplete. Retry or check the original source.');
    }
    if (general?.remotive_snapshot_retrieved_at && Date.now() - Date.parse(general.remotive_snapshot_retrieved_at) > 48 * 60 * 60 * 1000) {
      const ageHours = Math.floor((Date.now() - Date.parse(general.remotive_snapshot_retrieved_at)) / 3600000);
      notices.push(`The last valid Remotive snapshot is ${ageHours} hours old. Older listings are shown for reference and are not confirmed current; verify availability at the original posting.`);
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

  useEffect(() => () => { activeSearch.current?.abort(); cvReadGeneration.current += 1; }, []);

  useEffect(() => {
    const initial = params.get('q');
    if (initial && initial.length >= 2) runSearch(initial);
  }, []);

  const handleCvFile = async file => {
    const request = ++cvReadGeneration.current;
    setCvError(''); setCvText(''); setCvName('');
    setConsentOpen(false); setConsentTerms([]);
    setCvReading(Boolean(file));
    if (!file) return;
    try {
      const text = await extractCvText(file);
      if (request !== cvReadGeneration.current) return;
      if (!text.trim()) throw new Error('This CV file does not contain readable text.');
      setCvText(text.slice(0, 120000));
      setCvName(file.name);
    } catch (readError) {
      if (request === cvReadGeneration.current) setCvError(readError?.message || 'Could not read this CV.');
    } finally {
      if (request === cvReadGeneration.current) setCvReading(false);
    }
  };

  const startCvMatch = () => {
    if (cvReading) return;
    const terms = cvSearchTerms(cvText);
    if (!terms.length) {
      setCvError('Add a CV with research skills and topics before matching.');
      return;
    }
    setConsentTerms(terms);
    setConsentOpen(true);
  };

  const confirmCvMatch = () => {
    if (!consentOpen || cvReading || !consentTerms.length) return;
    setConsentOpen(false);
    runSearch(consentTerms.join(' '));
  };

  return (
    <main className="eylo-page max-w-7xl careers-page">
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
            <button type="submit" disabled={careerSaving || careerGoalsLoading} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"><Plus size={15} aria-hidden="true" /> {careerSaving ? "Saving…" : "Save goal"}</button>
          </form>
          {careerGoalError && <p role="alert" className="mt-3 text-sm text-destructive">{careerGoalError} <button type="button" onClick={() => setCareerReload(n => n + 1)} className="underline">Reload</button></p>}
          {careerGoalNotice && <p role="status" className="mt-3 text-sm text-muted-foreground">{careerGoalNotice}</p>}
          <GoalMilestoneOverview goals={careerGoals} owner={owner} unavailable={careerGoalsLoading || Boolean(careerGoalError)} />
          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Saved career goals</h3>
            {careerGoalsLoading ? <p role="status" className="mt-2 text-sm text-muted-foreground">Loading your goals…</p>
              : careerGoals.length ? <ul className="mt-2 divide-y divide-border rounded-xl border border-border px-3">
                {careerGoals.filter(goal => goal.user_id === user.id).map(goal => <li key={goal.id}><Link to={'/life/goals?focus=' + encodeURIComponent(goal.id)} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm font-medium text-foreground hover:text-primary"><span className="truncate">{goal.title}</span><span className="shrink-0 text-xs text-muted-foreground">{goal.status || 'active'} · {goal.milestones?.filter(item => item.complete).length || 0}/{goal.milestones?.length || 0} milestones</span></Link></li>)}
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
            <h1 className="mt-5 max-w-2xl  text-4xl leading-tight tracking-tight text-foreground sm:text-5xl">Your next role, connected to your research.</h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">Research, European and remote jobs. Check each original posting.</p>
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
            <span>Search terms go to EURAXESS · job and university feeds are matched locally</span> <span aria-hidden="true">·</span> <a href="https://www.arbeitnow.com/" target="_blank" rel="noreferrer" className="hover:underline">Europe/UK listings by Arbeitnow</a> <span aria-hidden="true">·</span> <a href="https://remotive.com/remote-jobs/api" target="_blank" rel="noreferrer" className="hover:underline">Remote listings by Remotive</a>
            {sourceUrl && <a href={sourceUrl} target="_blank" rel="noreferrer" className="hover:underline">Source search <ExternalLink size={11} className="inline" /></a>}
            <p className="basis-full text-[10px] leading-5">Remotive delays public jobs by up to 24 hours; EYLO checks once per day.{remotiveSnapshotAt ? ` Last valid snapshot: ${remotiveSnapshotAgeHours} hours ago (${new Date(remotiveSnapshotAt).toLocaleString()}).` : ' Snapshot age is unavailable.'}</p>
          </div>
        </form>
      </section>

      {showPhdSources && (
        <section aria-label="Find a PhD at original sources" className="mt-6 rounded-2xl border border-primary/20 bg-card p-5 sm:p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">EYLO · Find a PhD</p>
          <h2 className="mt-2 text-lg font-semibold text-foreground">Find doctoral opportunities in EYLO</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            Search the connected listings below without leaving EYLO. FindAPhD is not connected to the in-app feed; original source searches remain optional for verification and additional coverage.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" disabled={loading} onClick={() => runSearch(query.trim() || 'PhD')} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Search size={14} /> Search PhD listings in EYLO</button>
          </div>
          <details open className="mt-4 text-xs text-muted-foreground"><summary className="cursor-pointer">Optional external source searches</summary><div className="mt-3 flex flex-wrap gap-3">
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
          <p className="mt-3 text-xs text-muted-foreground">Results open on the provider website when using these external search links. FindAPhD uses the topic above as search keywords; enter or change the research subject to update the link.</p></details>
        </section>
      )}

      <section className="mt-6 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]" aria-label="Career results">
        <div className="min-w-0 space-y-4">
          {sourceNotice && <div role="status" className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">{sourceNotice}</div>}
          {error && <div role="status" className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">{error}</div>}
          {!loading && (error || sourceNotice) && <button type="button" onClick={() => runSearch(searchedQuery)} className="min-h-10 rounded-lg border border-border px-4 text-sm">Retry search</button>}
          {!loading && (error || sourceNotice) && showPhdSources && (
            <div role="status" className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
              EYLO could not verify all doctoral listings. Retry the in-app search or optionally check the original providers.
            </div>
          )}
          {countries.length > 1 && <label className="block text-sm">Listing location<select aria-label="Listing location" value={country} onChange={event => setCountry(event.target.value)} className="mt-1 block w-full min-w-0 max-w-full rounded-lg border border-border bg-background p-2"><option value="">All retrieved locations</option>{countries.map(value => <option key={value} value={value}>{value}</option>)}</select></label>}
          <label className="block text-sm">Eligibility region<select aria-label="Eligibility region" value={eligibilityRegion} onChange={event => setEligibilityRegion(event.target.value)} className="mt-1 block w-full min-w-0 max-w-full rounded-lg border border-border bg-background p-2"><option value="">All listings; restrictions shown</option><option value="europe">Europe or worldwide</option><option value="usa">USA or worldwide</option><option value="other">Other specified regions or worldwide</option></select></label>
          {loading && <div role="status" className="flex items-center gap-3 rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" />Searching EURAXESS and loading Europe/UK and remote listings…</div>}
          {!loading && !error && items.length > 0 && <p className="text-xs text-muted-foreground">{rankedItems.length} matching research, Europe/UK and remote roles · {retrievedAt ? 'updated ' + new Date(retrievedAt).toLocaleString() : 'current source records'} · sorted by {cvText ? 'CV overlap' : 'search relevance'}</p>}
          {!loading && rankedItems.map(item => (
            <article key={item.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-primary">{item.source}</span>
                  {item.country && <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground"><MapPin size={11} />{item.country}</span>}
                  {item.location_scope === 'worldwide' && <span className="rounded-full border border-emerald-500/30 px-2 py-1 text-[9px] text-emerald-700">Worldwide remote</span>}
                  {item.location_scope === 'restricted' && <span className="rounded-full border border-amber-500/30 px-2 py-1 text-[9px] text-amber-700">Geographic restrictions apply</span>}
                  {item.location_scope === 'unspecified' && <span className="rounded-full border border-border px-2 py-1 text-[9px] text-muted-foreground">Eligibility not specified</span>}
                </div>
                {item.deadline && <span className="rounded-full border border-border px-2.5 py-1 text-[10px] text-muted-foreground">Deadline {item.deadline}</span>}
              </div>
              {item.salary && <p className="mt-2 text-xs text-muted-foreground"><strong className="text-foreground">Provider salary description:</strong> {item.salary}</p>}
              {item.job_type && <p className="mt-1 text-xs text-muted-foreground"><strong className="text-foreground">Employment type:</strong> {item.job_type.replace(/[_-]+/g, ' ')}</p>}
              {item.snapshot_is_stale && <p role="note" className="mt-3 rounded-lg border border-amber-500/30 bg-amber-50/60 p-3 text-xs text-amber-900">This listing comes from an old Remotive snapshot and may no longer be available. Verify it at the source.</p>}
              {item.review_flags?.length > 0 && <ul aria-label="Listing review flags" className="mt-3 space-y-2">{item.review_flags.map(flag => <li key={flag} role="note" className="rounded-lg border border-amber-500/30 bg-amber-50/60 p-3 text-xs text-amber-900">{REVIEW_FLAG_LABELS[flag] || 'Review this listing carefully against its original source.'}</li>)}</ul>}
              {item.published_at && <p className="mt-2 text-xs text-muted-foreground">Published {item.published_at.slice(0, 10)}</p>}
              <div className="mt-3 flex items-start gap-4">
                <EmployerLogo item={item} />
                <div className="min-w-0">
                  <h2 className="text-xl leading-7 text-foreground">{item.title}</h2>
                  {item.organization && <p className="mt-1 text-sm font-medium text-muted-foreground">{item.organization}</p>}
                </div>
              </div>
              {item.description && <p className="mt-3 line-clamp-4 text-sm leading-6 text-muted-foreground">{item.description}</p>}
              {item.match_terms?.length > 0 && <p className="mt-3 text-xs text-muted-foreground"><strong className="text-foreground">CV overlap:</strong> {item.match_terms.join(' · ')}</p>}
              {cvText && !item.match_terms?.length && <p className="mt-3 text-xs text-muted-foreground">No direct keyword overlap found in the listing text.</p>}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <span className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground"><ShieldCheck size={12} />Original record · inspect eligibility at source</span>
                <SourceRecordDetails record={item} label="View role details in EYLO" />
              </div>
            </article>
          ))}
          {!loading && staleItems.length > 0 && <details className="rounded-xl border border-amber-500/30 bg-amber-50/40 p-4 text-sm text-amber-950">
            <summary className="cursor-pointer font-semibold">Older Remotive snapshot listings ({staleItems.length}) · not treated as current matches</summary>
            <p className="mt-2 text-xs">Last valid snapshot: {remotiveSnapshotAt ? new Date(remotiveSnapshotAt).toLocaleString() : 'timestamp unavailable'}. Verify availability and eligibility at Remotive before acting.</p>
            <ul className="mt-3 space-y-2">{staleItems.map(item => <li key={item.id}><a href={item.source_url} target="_blank" rel="noopener noreferrer" className="font-medium underline">{item.title}</a>{item.country ? ` · ${item.country}` : ''}{item.salary ? ` · ${item.salary}` : ''}</li>)}</ul>
          </details>}
          {!loading && items.length > 0 && !rankedItems.length && !staleItems.length && <p role="status" className="rounded-lg border border-border p-3 text-xs text-muted-foreground">No listings match the selected eligibility region. Location restrictions remain provider supplied; verify each original posting.</p>}
          {!loading && hasMore && <button type="button" onClick={() => runSearch(searchedQuery, resultPage + 1)} className="min-h-11 rounded-lg border border-border px-4 text-sm font-semibold">Load more EURAXESS results</button>}
          {!loading && !error && items.length === 0 && <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center"><Briefcase size={24} className="mx-auto text-muted-foreground" /><h2 className="mt-3 text-lg font-semibold text-foreground">Find your research role</h2><p className="mt-2 text-sm text-muted-foreground">Search by field, methods, skills, PhD or postdoctoral role.</p></div>}
        </div>

        <aside className="h-fit min-w-0 rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><FileText size={18} /></span><div><h2 className="text-sm font-semibold text-foreground">Match to your CV</h2><p className="text-[11px] text-muted-foreground">Private, browser-side matching</p></div></div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">Your CV stays in this browser. EYLO compares its terms with listings downloaded from EURAXESS, university feeds, Arbeitnow and Remotive. It never decides eligibility or hiring fit.</p>
          <Link to="/cv-builder" className="mt-3 inline-flex min-h-10 items-center text-sm text-primary underline">Build and export a CV</Link>
          <label className="mt-4 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold text-foreground hover:bg-muted/40"><Upload size={14} />{cvReading ? 'Reading CV locally…' : cvName || 'Choose your CV'}<input className="sr-only" type="file" accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void handleCvFile(file); }} /></label>
          {cvError && <p role="alert" className="mt-2 text-xs text-destructive">{cvError}</p>}
          {cvText && <div className="mt-3 rounded-lg border border-border bg-muted/20 p-3"><p className="text-[10px] text-muted-foreground">Ready to match · {Math.min(cvText.length, 120000).toLocaleString()} characters</p><button type="button" onClick={startCvMatch} disabled={loading || cvReading} className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50">Match roles to my CV <ArrowRight size={14} /></button></div>}
          <p className="mt-3 text-[10px] text-muted-foreground">Supported: PDF, DOCX, TXT and Markdown · up to 5 MB. Scanned PDFs may need OCR.</p>
          <button type="button" disabled={supervisorLoading} onClick={loadSupervisors} className="mt-4 inline-flex min-h-9 items-center gap-2 text-xs font-semibold text-primary hover:underline">{supervisorLoading ? 'Searching profiles…' : 'Explore potential supervisors'} <ArrowRight size={13} /></button>
          {supervisorStatus && <p role="status" className="mt-2 text-xs text-muted-foreground">{supervisorStatus}</p>}
          {supervisors.map(person => <SourceRecordDetails key={person.id || person.profile_url || person.name} record={person} label={person.name} />)}
        </aside>
      </section>

      {consentOpen && <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/50 p-4" role="presentation">
        <section role="dialog" aria-modal="true" aria-labelledby="cv-match-title" className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">Before the search</p><h2 id="cv-match-title" className="mt-2 text-xl font-semibold text-foreground">Use CV keywords to find roles?</h2></div><button type="button" aria-label="Close" onClick={() => setConsentOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted"><X size={16} /></button></div>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">EYLO will send these extracted search terms to EURAXESS. Your CV file and full text stay in this browser. General Europe/UK and Remotive listings are downloaded without your CV terms and matched locally. Remotive listings may be delayed by up to 24 hours by the provider and the snapshot refreshes daily; check each posting’s location restrictions.</p>
          <div className="mt-4 flex flex-wrap gap-2">{consentTerms.map(term => <span key={term} className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">{term}</span>)}</div>
          <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" onClick={() => setConsentOpen(false)} className="min-h-10 rounded-lg border border-border px-4 text-sm font-semibold text-foreground">Cancel</button><button type="button" onClick={confirmCvMatch} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">Search EURAXESS + local listings <ArrowRight size={14} /></button></div>
        </section>
      </div>}
    </main>
  );
}
