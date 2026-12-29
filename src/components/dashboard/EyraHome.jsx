import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Bookmark, CalendarDays, FolderOpen, GraduationCap, Loader2, Search, Sparkles } from 'lucide-react';
import { buildUserProfile } from '@/lib/second-brain';
import { getLocalGreeting } from '@/lib/local-greeting';
import { promiseWithTimeout } from '@/lib/promise-timeout';
import { useCapabilities } from '@/lib/capabilities';
import { useAuth } from '@/lib/AuthContext';
import { visibleOwnerProfileState } from '@/lib/auth/owner-scoped-profile.mjs';
import './calm-home.css';

const HOME_PROFILE_TIMEOUT_MS = 12_000;

const EXAMPLE_QUESTIONS = [
  'How does sleep affect memory consolidation?',
  'Methods for detecting microplastics in drinking water',
  'Which factors predict PhD completion?',
];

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

  // One short list of the newest work, instead of three separate panels.
  const recentItems = [
    ...projects.slice(0, 3).map(project => ({ key: 'project-' + project.id, kind: 'Project', icon: FolderOpen, title: project.title, to: '/projects/' + encodeURIComponent(project.id) })),
    ...papers.slice(0, 2).map((paper, index) => ({ key: 'paper-' + (paper.id || paper.paper_id || index), kind: 'Paper', icon: Bookmark, title: paper.title || 'Untitled paper', to: '/library' })),
    ...recentSearches.slice(0, 2).map((search, index) => ({ key: 'search-' + (search.id || index), kind: 'Search', icon: Search, title: search.query, to: '/home?q=' + encodeURIComponent(search.query) })),
  ].slice(0, 5);
  // Deadlines appear only when there is something due.
  const today = new Date();
  const todayKey = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
  const deadlines = (profile?.tasks || [])
    .filter(task => task.due_date && task.due_date >= todayKey && task.status !== 'done')
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 3);
  const unavailable = [['projects', 'Projects'], ['papers', 'Saved research'], ['searches', 'Recent searches'], ['tasks', 'Deadlines']]
    .filter(([source]) => hasSourceWarning(source)).map(([, label]) => label);
  const openEyra = () => window.dispatchEvent(new CustomEvent('eylo:open-eyra', { detail: { draft: homeQuery.trim() } }));

  return (
    <main className="eylo-home calm-home premium-personal-dashboard" aria-labelledby="home-title">
      <div className="calm-home-column">
        <p className="calm-greeting">{greeting.greeting}{firstName ? `, ${firstName}` : ''}</p>
        <h1 id="home-title">What would you like to explore today?</h1>

        <form onSubmit={submitSearch} className="calm-composer">
          <label htmlFor="home-research-query" className="sr-only">Research topic or question</label>
          <textarea id="home-research-query" rows={2} value={homeQuery} onChange={event => setHomeQuery(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submitSearch(event); }}
            maxLength={1000} placeholder="Type a question or a topic" />
          <div className="calm-composer-actions">
            <button type="button" className="calm-button" disabled={!eyraReady} onClick={openEyra}><Sparkles size={16} aria-hidden="true" /> Open EYRA</button>
            <button type="submit" className="calm-button is-primary" disabled={!homeQuery.trim()} aria-label="Search research"><Search size={16} aria-hidden="true" /> Search</button>
          </div>
        </form>
        <p className="calm-note">Check original papers before drawing conclusions. EYRA may be unavailable, and its suggestions need researcher review.</p>
        {!eyraReady && !capabilitiesLoading && <p className="calm-note" role="status">EYRA is currently unavailable. Research search remains accessible.</p>}

        <nav aria-label="Quick workspace actions" className="calm-actions">
          <Link to="/search"><Search size={16} aria-hidden="true" /> Discover research</Link>
          <Link to="/learn"><GraduationCap size={16} aria-hidden="true" /> Learn and teach</Link>
          <Link to="/projects?new=1"><FolderOpen size={16} aria-hidden="true" /> Create a project</Link>
          <Link to="/labs/data"><BarChart3 size={16} aria-hidden="true" /> Analyze data</Link>
        </nav>

        <section className="calm-recent" aria-labelledby="workspace-heading">
          <h2 id="workspace-heading">Continue</h2>
          {!loaded ? (
            <p className="calm-state" role="status"><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Loading your workspace…</p>
          ) : profileError ? (
            <p className="calm-state" role="status">Your workspace could not be loaded. <button type="button" onClick={retryProfile} className="calm-link">Try again</button></p>
          ) : (
            <>
              {unavailable.length > 0 && <p className="calm-state" role="status">{unavailable.join(', ')} temporarily unavailable. <button type="button" onClick={retryProfile} className="calm-link">Try again</button></p>}
              {recentItems.length > 0 ? (
                <ul>
                  {recentItems.map(({ key, kind, icon: Icon, title, to }) => (
                    <li key={key}><Link to={to}><Icon size={16} aria-hidden="true" /><span className="calm-title">{title}</span><span className="calm-kind">{kind}</span></Link></li>
                  ))}
                </ul>
              ) : unavailable.length === 0 && (
                <>
                  <p className="calm-state">Nothing here yet. Try one of these:</p>
                  <ul>
                    {EXAMPLE_QUESTIONS.map(question => (
                      <li key={question}><button type="button" onClick={() => onSearch(question)}><Search size={16} aria-hidden="true" /><span className="calm-title">{question}</span></button></li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
          {deadlines.length > 0 && (
            <>
              <h2 className="mt-8">Upcoming deadlines</h2>
              <ul>
                {deadlines.map(task => (
                  <li key={task.id}><Link to="/calendar"><CalendarDays size={16} aria-hidden="true" /><span className="calm-title">{task.title}</span><time className="calm-kind" dateTime={task.due_date}>{task.due_date}</time></Link></li>
                ))}
              </ul>
            </>
          )}
          <nav aria-label="More of your workspace" className="calm-more">
            <Link to="/projects">Projects</Link>
            <Link to="/library">Library</Link>
            <Link to="/history">History</Link>
            <Link to="/tools">All tools</Link>
          </nav>
        </section>
      </div>
    </main>
  );
}
