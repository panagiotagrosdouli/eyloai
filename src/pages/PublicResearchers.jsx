import { ResearcherPhoto } from '@/components/discovery/ResearchPhotos';
import SkipToContent from '@/components/SkipToContent';
import SourceRecordDetails from '@/components/discovery/SourceRecordDetails';
import '@/pages/landing.css';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Copy, Loader2, Mail, Search } from 'lucide-react';
import { searchOpenAlexAuthors, searchResearchPeopleByPublications } from '@/lib/eyra-api';
import LanguageSelect from '@/components/marketing/LanguageSelect';
import ThemeToggle from '@/components/marketing/ThemeToggle';
import BrandLogo from '@/components/brand/BrandLogo';
import { useAuth } from '@/lib/AuthContext';
import { discoveryBrowserScope, readDiscoveryBrowserList, writeDiscoveryBrowserList } from '@/lib/discovery-browser-storage.mjs';
import { isValidEmailAddress, parseResearchEmailDraft } from '@/lib/research-email.mjs';

const examples = ['Robotics and machine learning', 'Public health', 'Climate adaptation'];
// Never adopt pre-existing unscoped outreach drafts. Their owner is unknown,
// and drafts can contain private emails, research ideas and correspondence.
function browserStores() {
  if (typeof window === 'undefined') return {};
  try { return { local: window.localStorage, session: window.sessionStorage }; }
  catch { return {}; }
}

export default function PublicResearchers() {
  const { status: authStatus, user, initializeAuth } = useAuth();
  const scope = useMemo(() => discoveryBrowserScope(authStatus, user?.id), [authStatus, user?.id]);
  const scopeKey = scope ? `${scope.storage}:${scope.namespace}` : '';
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  const [researchers, setResearchers] = useState([]);
  const [institutionFilter, setInstitutionFilter] = useState('');
  const [profileOnly, setProfileOnly] = useState(false);
  const visibleResearchers = useMemo(() => researchers.filter(person =>
    (!institutionFilter.trim() || String(person.institution || '').toLocaleLowerCase().includes(institutionFilter.trim().toLocaleLowerCase())) &&
    (!profileOnly || Boolean(person.profile_url))
  ), [researchers, institutionFilter, profileOnly]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');
  const [draftState, setDraftState] = useState({ scopeKey: '', selected: null, copied: false, institutionalEmail: '', message: '' });
  const [outreachState, setOutreachState] = useState({ scopeKey: '', values: [] });
  // Reads are owner-filtered synchronously during rendering. Account changes
  // must not flash the previous user's recipient, email address or draft.
  const currentDraft = draftState.scopeKey === scopeKey
    ? draftState : { selected: null, copied: false, institutionalEmail: '', message: '' };
  const { selected, copied, institutionalEmail, message: outreachMessage } = currentDraft;
  const outreachRecords = outreachState.scopeKey === scopeKey ? outreachState.values : [];
  const updateDraftState = patch => setDraftState(previous => ({
    ...(previous.scopeKey === scopeKey ? previous : {}),
    scopeKey,
    ...patch,
  }));
  const setSelected = selected => updateDraftState({ selected });
  const setCopied = copied => updateDraftState({ copied });
  const setInstitutionalEmail = institutionalEmail => updateDraftState({ institutionalEmail });
  const setOutreachMessage = message => updateDraftState({ message });
  const persistOutreach = records => {
    if (!scope || !writeDiscoveryBrowserList(scope, 'outreach', records, browserStores())) return false;
    setOutreachState({ scopeKey, values: records.slice(0, 50) });
    return true;
  };
  const topic = params.get('q') || '';

  useEffect(() => {
    // Public /academics does not use PublicEntry; initialize session state
    // before displaying any account-specific browser data.
    if (authStatus === 'idle') void initializeAuth();
  }, [authStatus, initializeAuth]);

  useEffect(() => {
    setOutreachState({ scopeKey, values: readDiscoveryBrowserList(scope, 'outreach', browserStores()) });
    setDraftState({ scopeKey, selected: null, copied: false, institutionalEmail: '', message: '' });
  }, [scope, scopeKey]);

  useEffect(() => { setQuery(topic); }, [topic]);

  useEffect(() => {
    // Invalidate a draft and its target details when a new query arrives.
    // Otherwise an inquiry composed for the previous researcher can be saved
    // against the new search topic or opened with stale recipient details.
    setInstitutionFilter('');
    setProfileOnly(false);
    setSelected(null);
    setCopied(false);
    setInstitutionalEmail('');
    setOutreachMessage('');
    if (!topic.trim()) { setResearchers([]); setSearched(false); setLoading(false); setError(''); return; }
    let active = true;
    setLoading(true);
    setSearched(true);
    setError('');
    Promise.allSettled([
      searchOpenAlexAuthors(topic, 20, { throwOnError: true, publicationFallback: false }),
      searchResearchPeopleByPublications(topic, 20, { throwOnError: true }),
    ]).then(outcomes => {
      if (!active) return;
      if (outcomes.every(outcome => outcome.status === 'rejected')) {
        setError('Researcher indexes are unavailable right now. Please try again.');
        setResearchers([]);
        return;
      }
      const [byName, byWork] = outcomes.map(outcome => outcome.status === 'fulfilled' && Array.isArray(outcome.value) ? outcome.value : []);
      // Someone who typed a person's name wants that person first. For a topic,
      // the authors of matching papers come before records that share a word.
      /** @type {(value: unknown) => string[]} */
      const words = value => String(value || '').toLowerCase().match(/\p{L}+/gu) || [];
      const typed = words(topic);
      const isNamed = person => typed.every(word => words(person.name).includes(word)) && words(person.name).length <= typed.length + 1;
      const combined = [...byName.filter(isNamed), ...byWork, ...byName];
      const seen = new Set();
      const unique = combined.filter(person => {
        const key = String(person.id || person.profile_url || person.name || '').toLowerCase();
        if (!person.name || !key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      setResearchers(unique.slice(0, 30));
    }).catch(() => { if (active) setError('Could not load public scholarly profiles.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [topic]);

  const createDraft = researcher => {
    setCopied(false);
    setInstitutionalEmail('');
    setOutreachMessage('');
    setSelected({
      name: researcher.name,
      draft: `Subject: Research collaboration or supervision inquiry — ${topic}

Dear Professor / Dr. ${researcher.name},

I am interested in ${topic} and found your public scholarly profile while exploring related work through EYLO and OpenAlex.

I would be grateful to learn whether you are accepting research inquiries, doctoral candidates or collaborations in this area, or whether you could direct me to the appropriate university application process.

I understand your availability is not confirmed by EYLO. I can share a brief research summary and CV if helpful.

Best regards,
[Your name]
[Your affiliation]`,
    });
  };

  const copyDraft = async () => {
    try { await navigator.clipboard.writeText(selected.draft); setCopied(true); }
    catch { setCopied(false); }
  };
  const upsertOutreach = (status = 'draft') => {
    if (!selected || !scope) return;
    const email = institutionalEmail.trim().toLowerCase();
    const key = selected.name + '|' + topic;
    const entry = {
      key, name: selected.name, topic, email: isValidEmailAddress(email) ? email : '',
      draft: selected.draft, status, updatedAt: new Date().toISOString(),
    };
    const updated = [entry, ...outreachRecords.filter(item => item.key !== key)].slice(0, 50);
    if (!persistOutreach(updated)) { setOutreachMessage('Browser storage is unavailable; copy your draft before leaving.'); return; }
    setOutreachMessage(status === 'draft' ? 'Draft saved in this browser for the current account or tab.' : 'Email app opened. The message has not been confirmed sent.');
  };

  const openEmailDraft = () => {
    if (!selected || !isValidEmailAddress(institutionalEmail.trim())) {
      setOutreachMessage('Enter a verified institutional email address before preparing an email.');
      return;
    }
    const { subject, body } = parseResearchEmailDraft(selected.draft);
    const url = 'mailto:' + encodeURIComponent(institutionalEmail.trim()) + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    upsertOutreach('email_app_opened');
    window.location.href = url;
  };

  const updateRecordStatus = (key, status) => {
    const updated = outreachRecords.map(item => item.key === key ? { ...item, status, updatedAt: new Date().toISOString() } : item);
    persistOutreach(updated);
  };

  return (
    <main className="eylo-company min-h-screen bg-[var(--company-surface)] text-[var(--company-ink)]">
      <SkipToContent />
      <header className="sticky top-0 z-30 border-b border-[var(--company-border)] bg-[var(--company-surface)] backdrop-blur-xl"><div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-9"><Link to="/" aria-label="EYLO company homepage"><BrandLogo brand="eylo" size="nav" priority /></Link><div className="flex items-center gap-2"><Link to="/" className="hidden min-h-11 items-center gap-2 px-2 text-sm font-semibold text-[var(--company-muted)] hover:underline sm:inline-flex"><ArrowLeft size={16}/> EYLO Home</Link><LanguageSelect className="is-compact" /><ThemeToggle /></div></div></header>
      <div id="main-content" tabIndex={-1} className="scroll-mt-24 mx-auto max-w-7xl px-5 pb-24 pt-12 sm:px-9 sm:pt-16">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--company-muted)]">PUBLIC SCHOLARLY PROFILES</p>
        <h1 className="mt-4 text-4xl font-semibold leading-[1.08] tracking-[-.045em] [text-wrap:balance] sm:text-6xl">Find researchers.</h1>
        <p className="mt-5 max-w-3xl text-base leading-8 text-[var(--company-muted)]">Find people through their papers. Availability is not confirmed.</p>
        <form onSubmit={event => { event.preventDefault(); if(query.trim().length > 1) setParams({q:query.trim().slice(0,180)}); }} role="search" className="mt-8 flex max-w-3xl items-center gap-2 rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-2 shadow-sm focus-within:ring-2 focus-within:ring-[#8FBAD3]"><Search size={18} className="ml-3 shrink-0 text-[var(--company-muted)]"/><label htmlFor="faculty-query" className="sr-only">Research field or researcher</label><input id="faculty-query" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Research field, supervisor or topic" className="min-w-0 flex-1 bg-transparent px-2 py-3 text-sm outline-none"/><button type="submit" disabled={loading || query.trim().length<2} className="min-h-11 rounded-xl company-primary px-5 text-sm font-semibold text-white disabled:opacity-50">Search</button></form>
        <div className="mt-4 flex flex-wrap gap-2">{examples.map(term=><button key={term} type="button" onClick={()=>setParams({q:term})} className="rounded-full border border-[var(--company-border)] px-3 py-2 text-xs text-[var(--company-muted)] hover:bg-[var(--company-soft)]">{term}</button>)}</div>
        {loading && <div role="status" className="mt-12 flex items-center gap-3 text-[var(--company-muted)]"><Loader2 className="animate-spin" size={20}/> Looking up researcher records…</div>}
        {error && <div role="alert" className="mt-9 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">{error}</div>}
        {searched && !loading && !error && <p className="mt-9 text-sm text-[var(--company-muted)]">{researchers.length ? `${researchers.length} relevant public profiles found` : "No public profiles matched this query. Try another topic or researcher name."}</p>}
        {!loading && !error && researchers.length > 0 && <section aria-label="Filter researcher results" className="mt-5 flex flex-wrap items-end gap-4 rounded-xl border border-[var(--company-border)] bg-[var(--company-soft)] p-4">
          <label className="min-w-0 basis-full text-xs font-semibold sm:flex-1 sm:basis-0">Institution
            <input value={institutionFilter} onChange={event => setInstitutionFilter(event.target.value)} placeholder="Filter returned institutions" className="mt-1 block min-h-11 w-full rounded-lg border border-[var(--company-border)] bg-[var(--company-surface)] px-3 text-sm font-normal" />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={profileOnly} onChange={event => setProfileOnly(event.target.checked)} /> With source profile</label>
          <button type="button" onClick={() => { setInstitutionFilter(''); setProfileOnly(false); }} className="min-h-11 px-2 text-sm font-semibold underline">Clear filters</button>
          <p role="status" className="w-full text-xs text-[var(--company-muted)]">Showing {visibleResearchers.length} of {researchers.length} returned profiles. Filters apply to these results only.</p>
        </section>}
        {!loading && !error && researchers.length > 0 && visibleResearchers.length === 0 && <p className="mt-6 text-sm text-[var(--company-muted)]">No returned profiles match these filters. Clear filters or search another topic.</p>}
        {!loading && <div className="mt-7 grid gap-4 md:grid-cols-2">{visibleResearchers.map(person=><article key={person.id || person.profile_url || person.name} className="rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-5 sm:p-6 shadow-[0_12px_25px_-24px_rgba(24,54,76,.3)]"><ResearcherPhoto person={person} /><div className="flex items-start gap-3"><div className="min-w-0"><h2 className="text-lg font-bold tracking-tight">{person.name}</h2><p className="mt-1 text-xs leading-5 text-[var(--company-muted)]">{person.institution || 'Institution not listed'}</p><p className="mt-2 text-xs text-[var(--company-muted)]">{typeof person.works_count==='number'?person.works_count+' indexed works · ':''}Scholarly directory data</p>{Array.isArray(person.openalex_topics) && person.openalex_topics.length > 0 && <div className="mt-3"><p className="text-xs font-semibold">Indexed publication topics</p><div className="mt-2 flex flex-wrap gap-1.5">{person.openalex_topics.slice(0, 4).filter(topic => topic.name).map(topic => <Link key={topic.id} to={'/academics?q=' + encodeURIComponent(topic.name.slice(0, 180))} className="inline-flex min-h-9 items-center rounded-md border border-[var(--company-border)] bg-[var(--company-soft)] px-2 py-1 text-xs hover:underline" aria-label={'Find researchers working on ' + topic.name}>{topic.name}</Link>)}</div></div>}</div></div><div className="mt-6 flex flex-wrap gap-3">{person.profile_url && <SourceRecordDetails record={person} label="View researcher profile" />}{/^https:\/\/openalex\.org\/A\d+$/i.test(String(person.openalex_id || '')) && <a href={'https://openalex.org/works?filter=authorships.author.id%3A' + encodeURIComponent(person.openalex_id.split('/').pop())} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--company-border)] px-3 text-xs font-semibold hover:bg-[var(--company-soft)]"><BookOpen size={14} aria-hidden="true" /> Indexed publications</a>}{typeof person.orcid === 'string' && /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(person.orcid) && <a href={'https://orcid.org/' + person.orcid} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--company-border)] px-3 text-xs font-semibold hover:bg-[var(--company-soft)]" aria-label={'Open indexed ORCID record for ' + person.name}>ORCID <ArrowRight size={14} aria-hidden="true" /></a>}<button type="button" onClick={()=>createDraft(person)} className="inline-flex items-center gap-2 rounded-xl company-primary px-4 py-2.5 text-xs font-semibold text-white">Prepare inquiry <ArrowRight size={14}/></button></div></article>)}</div>}
        {selected && <section aria-label="Research outreach draft" className="mt-10 max-w-4xl rounded-2xl border border-[var(--company-border)] bg-[var(--company-soft)] p-6 sm:p-8"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.14em] text-[var(--company-muted)]">Editable outreach draft</p><h2 className="mt-2 text-2xl font-bold">Contact {selected.name}</h2></div><button onClick={copyDraft} type="button" className="inline-flex items-center gap-2 rounded-xl company-primary px-4 py-2.5 text-sm font-semibold text-white"><Copy size={15}/>{copied?'Copied':'Copy draft'}</button></div><textarea value={selected.draft} onChange={event=>setSelected({...selected,draft:event.target.value})} rows={13} aria-label="Edit your outreach message" className="mt-5 w-full resize-y rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] p-4 text-sm leading-6 outline-none focus:ring-2 focus:ring-[#8FBAD3]"/><div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"><div><label htmlFor="official-email" className="text-xs font-semibold text-[var(--company-muted)]">Verified institutional email (enter manually)</label><input id="official-email" type="email" value={institutionalEmail} onChange={event=>{setInstitutionalEmail(event.target.value);setOutreachMessage('');}} placeholder="researcher@university.edu" className="mt-2 min-h-11 w-full rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] px-4 text-sm outline-none focus:ring-2 focus:ring-[#8FBAD3]"/></div><button type="button" onClick={openEmailDraft} disabled={!scope || !isValidEmailAddress(institutionalEmail.trim())} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl company-primary px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"><Mail size={16}/> Open email app</button></div>
        <button type="button" onClick={()=>upsertOutreach('draft')} disabled={!scope} className="mt-3 rounded-xl border border-[var(--company-border)] bg-[var(--company-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--company-muted)] disabled:opacity-50">Save draft on this device</button>
        {outreachMessage && <p role="status" className="mt-3 text-xs font-medium text-[var(--company-muted)]">{outreachMessage}</p>}
        <p className="mt-3 text-xs leading-6 text-[var(--company-muted)]">Only enter an address you independently verified on an official university website. Opening your email app does not send the message. A meeting is confirmed only when the researcher agrees.</p></section>}
        {outreachRecords.length > 0 && <section aria-label="Your outreach tracker" className="mt-12 max-w-5xl rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-6 sm:p-8"><p className="text-xs font-bold uppercase tracking-[.16em] text-[var(--company-muted)]">{authStatus === 'authenticated' ? 'Stored for this account on this browser' : 'Guest drafts stored for this browser tab'}</p><h2 className="mt-2 text-2xl font-bold tracking-tight">Your research inquiries</h2><p className="mt-3 text-sm leading-7 text-[var(--company-muted)]">Track drafts and responses manually. EYLO does not monitor email replies or confirm professor availability.</p><div className="mt-6 divide-y divide-[#E6EEF3]">{outreachRecords.map(item=><article key={item.key} className="flex flex-wrap items-center justify-between gap-4 py-4"><div><p className="text-sm font-bold">{item.name}</p><p className="mt-1 text-xs text-[var(--company-muted)]">{item.topic} · {item.status === 'email_app_opened' ? 'Email app opened (not confirmed sent)' : item.status === 'sent' ? 'Marked sent by you' : item.status === 'accepted' ? 'Acceptance reported by you' : 'Draft'}</p></div><div className="flex flex-wrap items-center gap-2">{item.status !== 'sent' && item.status !== 'accepted' && <button type="button" onClick={()=>updateRecordStatus(item.key,'sent')} className="rounded-lg border border-[var(--company-border)] px-3 py-2 text-xs font-semibold text-[var(--company-muted)]">I sent this email</button>}{item.status === 'sent' && <button type="button" onClick={()=>updateRecordStatus(item.key,'accepted')} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--company-border)] px-3 py-2 text-xs font-semibold text-[var(--company-muted)]"><CheckCircle2 size={14}/> Professor accepted</button>}<button type="button" onClick={()=>{const updated=outreachRecords.filter(record=>record.key!==item.key);persistOutreach(updated);}} className="rounded-lg border border-[var(--company-border)] px-3 py-2 text-xs text-[var(--company-muted)]">Remove</button></div></article>)}</div></section>}
        <div className="mt-14 flex items-center gap-3 rounded-2xl bg-[var(--company-soft)] p-6 text-sm text-[var(--company-muted)]"><BookOpen className="shrink-0 text-[var(--company-muted)]" size={21}/><span>Search results are derived from public research indexes. A matching profile does not imply endorsement, availability or agreement to supervise.</span></div>
      </div>
    </main>
  );
}
