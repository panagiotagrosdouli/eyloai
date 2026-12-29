import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bookmark, FolderOpen, Loader2, Search, Sparkles } from 'lucide-react';
import { buildUserProfile } from '@/lib/second-brain';
import { getLocalGreeting } from '@/lib/local-greeting';
import { promiseWithTimeout } from '@/lib/promise-timeout';
import { useCapabilities } from '@/lib/capabilities';
import { useAuth } from '@/lib/AuthContext';
import { visibleOwnerProfileState } from '@/lib/auth/owner-scoped-profile.mjs';

const HOME_PROFILE_TIMEOUT_MS = 12_000;

function ProjectRow({ project }) {
  const date = project.updated_date && !Number.isNaN(new Date(project.updated_date).getTime())
    ? new Date(project.updated_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null;

  return (
    <Link to={'/projects/' + encodeURIComponent(project.id)} className="unified-home-row group">
      <span className="unified-home-row-icon"><FolderOpen size={16} aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">{project.title}</span>
        <span className="mt-1 block text-xs text-muted-foreground">{project.status || 'Project'}{date ? ' · Updated ' + date : ''}</span>
      </span>
      <ArrowRight size={15} className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
    </Link>
  );
}

function EmptyState({ children, href, label }) {
  return (
    <div className="unified-home-empty">
      <p className="text-sm text-muted-foreground">{children}</p>
      <Link to={href} className="inline-flex min-h-9 items-center gap-1 text-xs font-bold text-primary hover:underline">
        {label} <ArrowRight size={13} aria-hidden="true" />
      </Link>
    </div>
  );
}

export default function EyraHome({ onSearch }) {
  const [profileState, setProfileState] = useState({ ownerId: null, data: null, loaded: false, error: false });
  const [homeQuery, setHomeQuery] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const { data: capabilities, loading: capabilitiesLoading } = useCapabilities();
  const { user: authUser } = useAuth();
  const ownerId = authUser?.id ?? null;

  useEffect(() => {
    let active = true;
    setProfileState({ ownerId, data: null, loaded: false, error: false });
    if (!ownerId) return () => { active = false; };

    promiseWithTimeout(buildUserProfile(), HOME_PROFILE_TIMEOUT_MS, 'Workspace data took too long to load.')
      .then(data => {
        if (active) setProfileState({ ownerId, data, loaded: true, error: false });
      })
      .catch(() => {
        if (active) setProfileState({ ownerId, data: null, loaded: true, error: true });
      });

    return () => { active = false; };
  }, [loadAttempt, ownerId]);

  const retryProfile = () => setLoadAttempt(attempt => attempt + 1);
  const ownedProfileState = visibleOwnerProfileState(profileState, ownerId);
  const profile = ownedProfileState?.data ?? null;
  const loaded = ownedProfileState?.loaded ?? false;
  const profileError = ownedProfileState?.error ?? false;
  const projects = profile?.activeProjects || [];
  const papers = profile?.papers || [];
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

  const submitSearch = event => {
    event.preventDefault();
    if (homeQuery.trim()) onSearch(homeQuery.trim());
  };

  return (
    <main className="eylo-home unified-home premium-personal-dashboard min-h-[calc(100vh-4.5rem)]" aria-labelledby="home-title">
      <div className="unified-home-shell mx-auto w-full max-w-[1180px] px-4 pb-14 pt-5 sm:px-8 sm:pt-8 lg:px-10">
        <section className="unified-home-hero" aria-labelledby="home-title">
          <div className="unified-home-hero-top">
            <Link to="/home" className="unified-brand-lockup" aria-label="EYLO home">
              <span className="unified-brand-name">EYLO</span>
              <span className="unified-brand-divider" aria-hidden="true">·</span>
              <span className="unified-brand-assistant"><Sparkles size={13} aria-hidden="true" /> EYRA</span>
            </Link>
            <span className="unified-workspace-status"><span aria-hidden="true" /> Private workspace</span>
          </div>

          <div className="unified-home-hero-grid">
            <div className="unified-home-intro">
              <p className="unified-home-kicker">{greeting.greeting}{firstName ? `, ${firstName}` : ''}</p>
              <h1 id="home-title">Your research,<br /><em>in one place.</em></h1>
              <p className="unified-home-lede">Search the evidence, save what matters and ask EYRA for the next step — without leaving your workspace.</p>
              <p className="sr-only">Find evidence. Build your research.</p>
            </div>

            <aside className="unified-eyra-card" aria-label="EYRA assistant">
              <div className="unified-eyra-card-heading"><span className="unified-eyra-mark"><Sparkles size={16} aria-hidden="true" /></span><span>EYRA</span><span className={`unified-eyra-dot ${eyraReady ? 'is-ready' : ''}`} aria-label={eyraReady ? 'EYRA available' : 'EYRA unavailable'} /></div>
              <h2>Think it through together.</h2>
              <p>Ask a question, compare sources or turn an idea into a plan.</p>
              <button type="button" disabled={!eyraReady} onClick={() => window.dispatchEvent(new CustomEvent('eylo:open-eyra', { detail: { draft: homeQuery.trim() } }))} className="unified-eyra-button">
                Open EYRA <ArrowRight size={15} aria-hidden="true" />
              </button>
            </aside>
          </div>

          <form onSubmit={submitSearch} className="unified-search-composer">
            <label htmlFor="home-research-query" className="sr-only">Research topic or question</label>
            <Search size={20} className="unified-search-icon" aria-hidden="true" />
            <textarea id="home-research-query" rows={2} value={homeQuery} onChange={event => setHomeQuery(event.target.value)} maxLength={1000} placeholder="What are you researching?" />
            <button type="submit" disabled={!homeQuery.trim()} aria-label="Search research"><ArrowRight size={18} aria-hidden="true" /></button>
          </form>
          <p className="unified-home-note">Check original papers before drawing conclusions.</p>
          {!eyraReady && !capabilitiesLoading && <p className="mt-2 text-xs text-[#c4d9e8]" role="status">EYRA is currently unavailable. Research search remains accessible.</p>}
          <p className="sr-only">EYRA may be unavailable, and its suggestions need researcher review.</p>
        </section>

        <section className="unified-home-start" aria-labelledby="start-heading">
          <div className="unified-home-section-heading">
            <div><p className="unified-home-kicker">Start here</p><h2 id="start-heading">What do you want to do?</h2></div>
            <Link to="/tools" className="unified-home-text-link">Browse all tools <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
          <nav aria-label="Quick workspace actions" className="unified-home-actions">
            <Link to="/search" className="unified-home-action is-primary"><span className="unified-home-action-icon"><Search size={20} aria-hidden="true" /></span><span><strong>Find evidence</strong><small>Search papers and sources</small></span><ArrowRight size={17} aria-hidden="true" /></Link>
            <Link to="/projects?new=1" className="unified-home-action"><span className="unified-home-action-icon"><FolderOpen size={20} aria-hidden="true" /></span><span><strong>Create a project</strong><small>Keep your work together</small></span><ArrowRight size={17} aria-hidden="true" /></Link>
            <Link to="/library" className="unified-home-action"><span className="unified-home-action-icon"><Bookmark size={20} aria-hidden="true" /></span><span><strong>Open your library</strong><small>Return to saved research</small></span><ArrowRight size={17} aria-hidden="true" /></Link>
          </nav>
        </section>

        <section className="unified-home-workspace" aria-labelledby="workspace-heading">
          <div className="unified-home-section-heading">
            <div><p className="unified-home-kicker">Your workspace</p><h2 id="workspace-heading">Pick up where you left off.</h2></div>
            <Link to="/projects" className="unified-home-text-link">View projects <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>

          {!loaded ? (
            <div className="unified-home-loading" role="status"><Loader2 className="animate-spin text-primary" /><span>Loading your workspace…</span></div>
          ) : profileError ? (
            <div className="unified-home-loading" role="status"><span>Your workspace could not be loaded.</span><button type="button" onClick={retryProfile} className="font-bold text-primary hover:underline">Try again</button></div>
          ) : (
            <div className="unified-home-data-grid">
              <article className="unified-home-data-card">
                <div className="unified-home-card-title"><span><FolderOpen size={16} aria-hidden="true" /> Projects</span><Link to="/projects" aria-label="View all projects"><ArrowRight size={15} aria-hidden="true" /></Link></div>
                {hasSourceWarning('projects') ? <EmptyState href="/projects" label="Open projects">Projects are temporarily unavailable.</EmptyState>
                  : projects.length ? <div className="unified-home-list">{projects.slice(0, 3).map(project => <ProjectRow key={project.id} project={project} />)}</div>
                    : <EmptyState href="/projects?new=1" label="Create project">No projects yet. Start with a question.</EmptyState>}
              </article>

              <article className="unified-home-data-card">
                <div className="unified-home-card-title"><span><Bookmark size={16} aria-hidden="true" /> Saved research</span><Link to="/library" aria-label="Open library"><ArrowRight size={15} aria-hidden="true" /></Link></div>
                {hasSourceWarning('papers') ? <EmptyState href="/library" label="Open library">Saved research is temporarily unavailable.</EmptyState>
                  : papers.length ? <div className="unified-home-list">{papers.slice(0, 3).map((paper, index) => <Link key={paper.id || paper.paper_id || paper.title + index} to="/library" className="unified-home-row group"><span className="unified-home-row-icon"><Bookmark size={16} aria-hidden="true" /></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-foreground">{paper.title || 'Untitled paper'}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{paper.authors || paper.year || 'Saved publication'}</span></span><ArrowRight size={15} className="shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" /></Link>)}</div>
                    : <EmptyState href="/search" label="Find evidence">No saved research yet.</EmptyState>}
              </article>

              <article className="unified-home-data-card">
                <div className="unified-home-card-title"><span><Search size={16} aria-hidden="true" /> Recent searches</span><Link to="/history" aria-label="Open search history"><ArrowRight size={15} aria-hidden="true" /></Link></div>
                {hasSourceWarning('searches') ? <EmptyState href="/history" label="Open history">Search history is temporarily unavailable.</EmptyState>
                  : recentSearches.length ? <div className="unified-home-list">{recentSearches.map((search, index) => <Link key={search.id || search.query + index} to={'/home?q=' + encodeURIComponent(search.query)} className="unified-home-row group"><span className="unified-home-row-icon"><Search size={16} aria-hidden="true" /></span><span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground group-hover:text-primary">{search.query}</span><ArrowRight size={15} className="shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" /></Link>)}</div>
                    : <EmptyState href="/search" label="Start searching">No recent searches yet.</EmptyState>}
              </article>
            </div>
          )}
        </section>

        <footer className="unified-home-footer">
          <span><Sparkles size={14} aria-hidden="true" /> EYLO keeps the workspace. EYRA helps you move forward.</span>
          <Link to="/learn">Learn how it works <ArrowRight size={13} aria-hidden="true" /></Link>
        </footer>
      </div>
    </main>
  );
}
