import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Bookmark, ChevronRight, FolderOpen, Lightbulb, Loader2, Plus, Search, Zap } from 'lucide-react';
import { buildUserProfile } from '@/lib/second-brain';
import { getLocalGreeting } from '@/lib/local-greeting';
import { promiseWithTimeout } from '@/lib/promise-timeout';
import { useCapabilities } from '@/lib/capabilities';
import { useAuth } from '@/lib/AuthContext';
import { visibleOwnerProfileState } from '@/lib/auth/owner-scoped-profile.mjs';
import EvidenceJourneyNav from '@/components/journey/EvidenceJourneyNav';
import PersonaJourneyPanel from '@/components/dashboard/PersonaJourneyPanel';

const HOME_PROFILE_TIMEOUT_MS = 12_000;


function ProjectRow({ project }) {
  const date = project.updated_date && !Number.isNaN(new Date(project.updated_date).getTime())
    ? new Date(project.updated_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null;
  return (
    <Link to={'/projects/' + encodeURIComponent(project.id)} className="group flex min-h-[4.5rem] items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-secondary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><FolderOpen size={18} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">{project.title}</span>
        <span className="mt-1 block text-xs text-muted-foreground">{project.status || 'Project'}{date ? ' · Updated ' + date : ''}</span>
      </span>
      <ChevronRight size={17} className="shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
    </Link>
  );
}

export default function EyraHome({ onSearch }) {
  // Never render a cached research profile for a different authenticated owner.
  // In-flight responses are also discarded when the account or load attempt changes.
  const [profileState, setProfileState] = useState({ ownerId: null, data: null, loaded: false, error: false });
  const [homeQuery, setHomeQuery] = useState('');
  const { data: capabilities, loading: capabilitiesLoading } = useCapabilities();
  const { user: authUser } = useAuth();
  const ownerId = authUser?.id ?? null;

  const [loadAttempt, setLoadAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setProfileState({ ownerId, data: null, loaded: false, error: false });
    if (!ownerId) return () => { active = false; };
    promiseWithTimeout(buildUserProfile(), HOME_PROFILE_TIMEOUT_MS, 'Workspace data took too long to load.')
      .then(next => {
        if (active) setProfileState({ ownerId, data: next, loaded: true, error: false });
      })
      .catch(() => {
        if (active) setProfileState({ ownerId, data: null, loaded: true, error: true });
      });
    return () => { active = false; };
  }, [loadAttempt, ownerId]);

  const retryProfile = () => setLoadAttempt(attempt => attempt + 1);
  // The render-time check closes the gap before React effects run on account change.
  const ownedProfileState = visibleOwnerProfileState(profileState, ownerId);
  const profile = ownedProfileState?.data ?? null;
  const loaded = ownedProfileState?.loaded ?? false;
  const profileError = ownedProfileState?.error ?? false;

  const projects = profile?.activeProjects || [];
  const papers = profile?.papers || [];
  const ideas = profile?.ideas || [];
  const workspaceWarnings = profile?.workspaceWarnings || [];
  const hasSourceWarning = source => workspaceWarnings.some(warning => warning.source === source);
  const displayName = profile?.user?.full_name || authUser?.user_metadata?.full_name || authUser?.user_metadata?.name || '';
  const firstName = String(displayName).trim().split(/\s+/)[0] || '';
  const greeting = getLocalGreeting(displayName);
  const eyraReady = !capabilitiesLoading && Boolean(capabilities?.ai);

  const seenQueries = new Set();
  const recentSearches = (profile?.searches || []).filter(item => {
    const query = String(item.query || '').trim();
    if (!query || seenQueries.has(query.toLocaleLowerCase())) return false;
    seenQueries.add(query.toLocaleLowerCase());
    return true;
  }).slice(0, 3);
  const today = new Date();
  const todayKey = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
  const upcoming = (profile?.tasks || [])
    .filter(task => task.due_date && task.due_date >= todayKey && task.status !== 'done')
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 3);

  return (
    <main className="eylo-home premium-personal-dashboard min-h-[calc(100vh-4.5rem)] bg-background text-foreground" aria-labelledby="home-title">
      <div className="eylo-home-content mx-auto w-full max-w-[1440px] px-4 pb-12 pt-5 sm:px-8 sm:pt-7 lg:px-10">
        <section aria-labelledby="home-title" className="eylo-home-hero premium-home-hero relative isolate overflow-hidden rounded-[28px] border border-border/80 bg-card p-6 shadow-sm sm:p-10 lg:p-14">
          <div className="mx-auto w-full max-w-6xl">
            <div className="mb-5 flex flex-wrap items-center gap-2" aria-label="Personal EYLO workspace">
              <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-primary">EYLO / private workspace</span>
              <span className="text-xs font-medium text-muted-foreground">{firstName ? `${firstName}'s EYLO` : 'Your EYLO'}</span>
            </div>
            <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_15rem] lg:items-end">
              <div className="premium-hero-main">
                <p className="eylo-home-eyebrow mb-3 inline-flex items-center text-[11px] font-bold uppercase tracking-[0.16em] text-primary">Your research journey</p>
                <p className="premium-greeting text-sm font-medium text-muted-foreground">{greeting.greeting}</p>
                <h1 id="home-title" className="eylo-home-title mt-1.5 max-w-4xl text-[1.8rem] font-semibold leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]">Where should your research go next?</h1>
                <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">Start with a question. EYLO will help you find source-linked evidence and turn it into a research plan.</p>
              </div>
              <aside aria-label="Workspace snapshot" className="premium-hero-snapshot hidden rounded-2xl border border-primary/15 bg-primary/[0.04] p-4 lg:block">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary">Workspace snapshot</p>
                <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                  {[
                    ['Projects', loaded ? projects.length : '—'],
                    ['Papers', loaded ? papers.length : '—'],
                    ['Searches', loaded ? recentSearches.length : '—'],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <p className="text-lg font-semibold text-foreground">{value}</p>
                      <p className="mt-1 text-[10px] text-muted-foreground">{label}</p>
                    </div>
                  ))}
                </div>
              </aside>
            </div>
            <p className="sr-only">Find evidence. Build your research.</p>
            <form onSubmit={event => { event.preventDefault(); if (homeQuery.trim()) onSearch(homeQuery.trim()); }} className="eylo-home-search mt-7 flex flex-col gap-3 rounded-2xl border border-border bg-background p-3">
              <label htmlFor="home-research-query" className="sr-only">Research topic or question</label>
              <textarea id="home-research-query" rows={3} value={homeQuery} onChange={event => setHomeQuery(event.target.value)}
                maxLength={1000} placeholder="Explore a research question, subject or idea…" className="min-h-28 w-full resize-y rounded-lg border border-transparent bg-transparent px-4 py-3 text-lg text-foreground placeholder:text-muted-foreground focus:border-primary/30 focus:outline-none" />
              <div className="flex flex-wrap justify-end gap-2">
                <button type="submit" disabled={!homeQuery.trim()} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50">
                  <Search size={17} aria-hidden="true" /> Search
                </button>
                <button type="button" disabled={!eyraReady} onClick={() => window.dispatchEvent(new CustomEvent('eylo:open-eyra', { detail: { draft: homeQuery.trim() } }))} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-primary/30 px-4 text-sm font-semibold text-primary disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"><Lightbulb size={17} aria-hidden="true" /> Ask EYRA</button>
              </div>
            </form>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">Check original papers before drawing conclusions.</p>
          </div>
          <p className="mx-auto mt-3 max-w-5xl text-xs text-muted-foreground">EYRA may be unavailable, and its suggestions need researcher review.</p>
          {!eyraReady && !capabilitiesLoading && <p className="mx-auto mt-2 max-w-5xl text-xs text-muted-foreground" role="status">EYRA is currently unavailable. Research search remains accessible.</p>}
        </section>
        <section className="eylo-home-journey mt-5" aria-labelledby="research-journey-heading">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary">One clear workflow</p>
              <h2 id="research-journey-heading" className="mt-1 text-lg font-semibold">From evidence to action</h2>
            </div>
            <p className="hidden max-w-md text-right text-xs text-muted-foreground sm:block">Choose any step.</p>
          </div>
          <EvidenceJourneyNav privateWorkspace className="mt-2" />
        </section>
        <PersonaJourneyPanel />
        <nav aria-label="Quick workspace actions" className="premium-quick-actions mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {[
            {title:'New project',href:'/projects?new=1',Icon:FolderOpen},
            {title:'Saved research',href:'/library',Icon:Bookmark},
            {title:'Learn & teach',href:'/learn',Icon:BookOpen},
            {title:'All tools',href:'/tools',Icon:Zap},
          ].map(({title,href,Icon}) => (
            <Link key={href} to={href} className="premium-quick-action flex min-h-14 items-center gap-2 rounded-xl border border-border bg-card px-3 py-3 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-secondary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
              <span className="premium-action-icon"><Icon size={20} className="shrink-0 text-primary" aria-hidden="true" /></span>
              <span>{title}</span>
            </Link>
          ))}
        </nav>

        <section aria-labelledby="workspace-hub-heading" className="eylo-home-hub mt-7">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">The intelligence workspace</p>
              <h2 id="workspace-hub-heading" className="mt-1 text-xl font-semibold">Explore your workspace</h2>
              <p className="mt-1 text-sm text-muted-foreground">From curiosity to discovery.</p>
            </div>
            <Link to="/tools" className="text-sm font-semibold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">All tools</Link>
          </div>
          <nav aria-label="Workspace areas" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { title: 'Research', description: 'Find and review scientific evidence.', href: '/workspace/literature-search', Icon: Search },
              { title: 'Learn', description: 'Study and build your knowledge.', href: '/learn', Icon: BookOpen },
              { title: 'Write', description: 'Start a document or research draft.', href: '/documents/new', Icon: BookOpen },
              { title: 'Studio', description: 'Explore creation and productivity tools.', href: '/tools', Icon: Zap },
              { title: 'Data', description: 'Explore research data and analysis.', href: '/labs/data', Icon: Zap },
              { title: 'Workspace', description: 'Organize your projects and research.', href: '/projects', Icon: FolderOpen },
              { title: 'Discover', description: 'Find researchers and collaborators.', href: '/researchers', Icon: Search },
            ].map(({ title, description, href, Icon }) => (
              <Link key={title} to={href} className="eylo-surface group flex min-h-24 items-start gap-3 p-4 transition-colors hover:border-primary/40 hover:bg-secondary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon size={20} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">{title}</span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">{description}</span>
                </span>
                <ArrowRight size={16} className="mt-1 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
              </Link>
            ))}
          </nav>
        </section>

        {loaded && workspaceWarnings.length > 0 && (
          <div role="status" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm text-foreground">
            <span>Some workspace data is temporarily unavailable. Retry to refresh the items that did not load.</span>
            <button type="button" onClick={retryProfile} className="min-h-9 rounded-lg border border-border px-3 text-xs font-semibold text-primary hover:bg-secondary">Retry loading data</button>
          </div>
        )}

        <div className="eylo-home-continue mt-6">
          <section aria-labelledby="continue-heading">
            <div className="eylo-home-section-heading mb-5 flex items-end justify-between gap-4 border-b border-border pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-primary">Your work</p>
                <h2 id="continue-heading" className="mt-1 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">Pick up where you left off</h2>
              </div>
              <Link to="/projects" className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-primary hover:underline">All projects <ArrowRight size={14} aria-hidden="true" /></Link>
            </div>

            {!loaded ? (
              <div className="grid min-h-28 place-items-center rounded-2xl border border-border bg-card" role="status"><Loader2 className="animate-spin text-primary" /><span className="sr-only">Loading your workspace</span></div>
            ) : profileError ? (
              <div className="rounded-2xl border border-border bg-card p-5">
                <p className="text-sm font-medium text-foreground">Your workspace could not be loaded.</p>
                <p className="mt-1 text-xs text-muted-foreground">The data service may be temporarily unavailable.</p>
                <button type="button" onClick={retryProfile} className="mt-3 text-xs font-semibold text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">Try again</button>
              </div>
            ) : (
              <div className="premium-recent-grid grid gap-6 lg:grid-cols-2">
                <div className="premium-recent-projects lg:col-span-2">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-bold tracking-tight text-foreground">Active projects</h3>
                    <Link to="/projects" className="text-[11px] font-semibold text-muted-foreground hover:text-primary">View all</Link>
                  </div>
                  {hasSourceWarning('projects') ? (
                    <p className="rounded-2xl border border-border bg-card px-4 py-4 text-xs text-muted-foreground">Projects are temporarily unavailable.</p>
                  ) : projects.length ? (
                    <div className="divide-y divide-border rounded-2xl border border-border/70 bg-card px-4">
                      {projects.slice(0, 3).map(project => <ProjectRow key={project.id} project={project} />)}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-border bg-card/60 p-5">
                      <div><h3 className="text-sm font-semibold text-foreground">No active projects yet.</h3><p className="mt-1 text-xs text-muted-foreground">Start with a research question.</p></div>
                      <Link to="/projects?new=1" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"><Plus size={14} aria-hidden="true" /> Create project</Link>
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Upcoming deadlines</h3>
                    <Link to="/calendar" className="text-xs font-semibold text-primary hover:underline">Open calendar</Link>
                  </div>
                  {hasSourceWarning('tasks') ? <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">Deadlines could not be loaded.</p>
                    : upcoming.length ? <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4">
                      {upcoming.map(task => <li key={task.id} className="flex min-h-12 items-center justify-between gap-4 py-3 text-sm">
                        <span className="min-w-0 truncate text-foreground">{task.title}</span><time dateTime={task.due_date} className="shrink-0 text-xs text-muted-foreground">{task.due_date}</time>
                      </li>)}
                    </ul> : <p className="rounded-xl border border-border/70 bg-card p-4 text-sm text-muted-foreground">No upcoming deadlines.</p>}
                </div>

                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Recent searches</h3>
                    <Link to="/history" className="text-[11px] font-semibold text-muted-foreground hover:text-primary">Search history</Link>
                  </div>
                  {hasSourceWarning('searches') ? (
                    <p className="rounded-2xl border border-border bg-card px-4 py-4 text-xs text-muted-foreground">Recent searches are temporarily unavailable.</p>
                  ) : recentSearches.length ? (
                    <div className="divide-y divide-border rounded-2xl border border-border/70 bg-card px-4">
                      {recentSearches.map((search, index) => (
                        <Link key={search.id || search.query + index} to={'/home?q=' + encodeURIComponent(search.query)} className="group flex min-h-12 items-center gap-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">
                          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground"><Search size={13} aria-hidden="true" /></span>
                          <span className="min-w-0 flex-1 truncate font-medium text-foreground group-hover:text-primary">{search.query}</span>
                          <ArrowRight size={14} className="shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-2xl border border-border/70 bg-card px-4 py-4 text-xs text-muted-foreground">No recent searches.</p>
                  )}
                </div>

                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Saved papers</h3>
                    <Link to="/library" className="text-[11px] font-semibold text-muted-foreground hover:text-primary">Open library</Link>
                  </div>
                  {hasSourceWarning('papers') ? (
                    <p className="rounded-2xl border border-border bg-card px-4 py-4 text-xs text-muted-foreground">Saved papers are temporarily unavailable.</p>
                  ) : papers.length ? (
                    <div className="divide-y divide-border rounded-2xl border border-border/70 bg-card px-4">
                      {papers.slice(0, 3).map((paper, index) => (
                        <Link key={paper.id || paper.paper_id || paper.title + index} to="/library" className="flex min-h-12 items-center gap-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">
                          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-secondary text-primary"><Bookmark size={13} aria-hidden="true" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-foreground">{paper.title || 'Untitled paper'}</span>
                            <span className="mt-0.5 block truncate text-xs text-muted-foreground">{paper.authors || paper.year || 'Saved publication'}</span>
                          </span>
                          <ArrowRight size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-2xl border border-border/70 bg-card px-4 py-4 text-xs text-muted-foreground">No saved publications yet.</p>
                  )}
                </div>

                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Research ideas</h3>
                    <Link to="/ideas" className="text-[11px] font-semibold text-muted-foreground hover:text-primary">Open ideas</Link>
                  </div>
                  {hasSourceWarning('ideas') ? (
                    <p className="rounded-2xl border border-border bg-card px-4 py-4 text-xs text-muted-foreground">Research ideas are temporarily unavailable.</p>
                  ) : ideas.length ? (
                    <div className="divide-y divide-border rounded-2xl border border-border/70 bg-card px-4">
                      {ideas.slice(0, 3).map((idea, index) => (
                        <Link key={idea.id || idea.title + index} to="/ideas" className="flex min-h-12 items-center gap-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">
                          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-secondary text-primary"><Lightbulb size={13} aria-hidden="true" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-foreground">{idea.title || 'Untitled idea'}</span>
                            <span className="mt-0.5 block truncate text-xs text-muted-foreground">{idea.category || idea.status || 'Research idea'}</span>
                          </span>
                          <ArrowRight size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-2xl border border-border/70 bg-card px-4 py-4 text-xs text-muted-foreground">No saved ideas yet.</p>
                  )}
                </div>
              </div>
            )}
          </section>


        </div>

        <section aria-labelledby="start-here-title" className="eylo-home-start mt-9 border-t border-border/70 pt-7">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="start-here-title" className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">New to EYLO? Start here.</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                Choose a task to get started.
              </p>
            </div>
            <Link to="/tools" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-primary hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">Browse all tools <ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
          <nav aria-label="Common starting actions" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {step:'1', title:'Find a publication', help:'Search scientific papers and open their original sources.', href: '/search', Icon:Search},
              {step:'2', title:'Save and review papers', help:'See your saved papers. To save a new one, start in Discover.', href: '/library', Icon:Bookmark},
              {step:'3', title:'Create a project', help:'Keep papers, ideas and next steps together.', href: '/projects?new=1', Icon:FolderOpen},
            ].map(({step,title,help,href,Icon}) => (
              <Link key={href} to={href} className="group flex min-h-20 items-start gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-sm font-bold text-primary" aria-hidden="true">{step}</span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-foreground">{title}</span><span className="mt-2 block text-xs leading-5 text-muted-foreground">{help}</span></span>
                <Icon size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
              </Link>
            ))}
          </nav>
          <details className="mt-4 rounded-2xl border border-border/80 bg-card/60 px-4 py-3">
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">More things you can do — research, studies and funding</summary>
            <nav aria-label="More starting actions" className="mt-3 grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
              {[
                {title:'Start a research journey', help:'Follow a question from sources to a review or thesis.', href: '/research-journey', Icon:BookOpen},
                {title:'Plan my studies', help:'Organize sessions, courses and exams.', href: '/study-planner', Icon:BookOpen},
                {title:'Find research funding', help:'Browse funding calls and eligibility.', href: '/opportunities', Icon:Zap},
                {title:'View all tools', help:'See every other feature whenever you need it.', href: '/tools', Icon:Search},
              ].map(({title,help,href,Icon}) => (
                <Link key={href} to={href} className="group flex min-h-20 items-start gap-3 rounded-xl border border-border bg-card p-4 hover:border-primary/40 hover:bg-secondary/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2">
                  <Icon size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-foreground">{title}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{help}</span></span>
                  <ArrowRight size={15} className="mt-1 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              ))}
            </nav>
          </details>
        </section>
      </div>
    </main>
  );
}
