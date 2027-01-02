import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bookmark, FolderOpen, Loader2, Search, Sparkles } from 'lucide-react';
import { buildUserProfile } from '@/lib/second-brain';
import { getLocalGreeting } from '@/lib/local-greeting';
import { promiseWithTimeout } from '@/lib/promise-timeout';
import { getPreferenceLocale } from '@/lib/preferences';
import { useCapabilities } from '@/lib/capabilities';
import { useAuth } from '@/lib/AuthContext';
import { visibleOwnerProfileState } from '@/lib/auth/owner-scoped-profile.mjs';
import { buildContinueItems, buildProjectSteps, countLabel } from '@/lib/home/workspace-summary.mjs';
import DayBoard, { NewPapers } from './DayBoard';
import GuestWorkOffer from './GuestWorkOffer';
import { FollowedTopics } from '@/components/monitoring/FollowTopic';
import ResearchConvergence from './ResearchConvergence';
import './calm-home.css';

const HOME_PROFILE_TIMEOUT_MS = 12_000;

const EXAMPLE_QUESTIONS = [
  'How does sleep affect memory consolidation?',
  'Methods for detecting microplastics in drinking water',
  'Which factors predict PhD completion?',
];

const EYRA_STARTERS = [
  'Turn my topic into a clear research question',
  'What could weaken my argument?',
  'Plan my next week of research',
];

// Each mode says what it really does and uses an existing destination.
const MODES = [
  { id: 'evidence', label: 'Find evidence', action: 'Search evidence', needsText: true,
    hint: 'Searches scholarly indexes and links to the original records.' },
  { id: 'compare', label: 'Compare studies', action: 'Open review workspace',
    hint: 'Compare papers you have saved, side by side. Text typed here is not carried over.' },
  { id: 'project', label: 'Start a project', action: 'Create project',
    hint: 'Opens a new project with your question as its starting goal.' },
  { id: 'learn', label: 'Learn a topic', action: 'Explain with sources',
    hint: 'Searches with explanations aimed at a student. Without a topic it opens your courses.' },
];

const counted = (count, one, many) => `${count} ${count === '1' ? one : many}`;
const TYPE_ICONS = { Project: FolderOpen, Paper: Bookmark, Search };
const dateFormat = { format: time => new Intl.DateTimeFormat(getPreferenceLocale(), { day: 'numeric', month: 'short', year: 'numeric' }).format(time) };

export default function EyraHome({ onSearch }) {
  const [profileState, setProfileState] = useState({ ownerId: null, data: null, loaded: false, error: false });
  const [homeQuery, setHomeQuery] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [modeId, setModeId] = useState('evidence');
  const navigate = useNavigate();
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

  const mode = MODES.find(item => item.id === modeId) || MODES[0];
  const query = homeQuery.trim();
  const canSubmit = !mode.needsText || Boolean(query);

  const submit = event => {
    event.preventDefault();
    if (!canSubmit) { document.getElementById('home-research-query')?.focus(); return; }
    if (mode.id === 'compare') navigate('/literature-review');
    else if (mode.id === 'project') navigate(query ? '/projects?new=1&idea=' + encodeURIComponent(query) : '/projects?new=1');
    else if (mode.id === 'learn') { if (query) onSearch({ topic: query, level: 'student', goal: 'understand' }); else navigate('/learn'); }
    else onSearch(homeQuery.trim());
  };

  const searches = profile?.searches || [];
  const tasks = profile?.tasks || [];
  const recentItems = buildContinueItems({ projects, papers, searches });
  const unavailable = [['projects', 'Active projects'], ['papers', 'Saved research'], ['searches', 'Recent searches'], ['tasks', 'Open tasks']]
    .filter(([source]) => hasSourceWarning(source)).map(([, label]) => label);
  const firstSession = loaded && !profileError && unavailable.length === 0 && recentItems.length === 0 && (profile?.projects || []).length === 0;

  const openTasks = tasks.filter(task => task.status !== 'done');

  // Counts come only from loaded workspace rows.
  const known = (source, value) => (!loaded || profileError ? '' : hasSourceWarning(source) ? 'Source unavailable' : value);
  const stageInfo = {
    question: known('searches', counted(countLabel(searches.length, 20), 'recent search', 'recent searches')),
    sources: known('papers', counted(countLabel(papers.length, 30), 'saved paper', 'saved papers')),
    project: known('projects', counted(countLabel(projects.length, 20), 'active project', 'active projects')),
    next: known('tasks', counted(countLabel(openTasks.length, 20), 'open task', 'open tasks')),
  };
  const current = loaded && !profileError && !hasSourceWarning('projects') ? projects[0] : null;
  const steps = current ? buildProjectSteps(current, hasSourceWarning('papers') ? null : papers) : [];
  const nextStep = steps.find(step => !step.done) || { to: `/projects/${encodeURIComponent(current?.id || '')}`, action: 'Open project' };
  const openEyra = () => window.dispatchEvent(new CustomEvent('eylo:open-eyra', { detail: { draft: query } }));

  const askEyra = draft => window.dispatchEvent(new CustomEvent('eylo:open-eyra', { detail: { draft } }));
  const flowProject = current
    ? { kind: 'Your project', title: current.title || 'Untitled project', to: `/projects/${encodeURIComponent(current.id)}` }
    : { kind: 'Next', title: 'Turn it into a project', to: '/projects?new=1' };
  const doneSteps = steps.filter(step => step.done).length;

  return (
    <main className="eylo-home calm-home premium-personal-dashboard" aria-labelledby="home-title">
      {ownerId && <GuestWorkOffer key={ownerId} ownerId={ownerId} onSaved={retryProfile} />}
      <section className="home-stage">
        <div className="home-grid">
          <div className="home-main">
            <p className="calm-greeting">{greeting.greeting}</p>
            <h1 id="home-title">What would you like to explore today?</h1>
            <form onSubmit={submit} className="calm-composer">
              <fieldset className="home-modes">
                <legend className="sr-only">Research mode</legend>
                {MODES.map(item => (
                  <label key={item.id}>
                    <input type="radio" name="research-mode" value={item.id} checked={item.id === mode.id} onChange={() => setModeId(item.id)} />
                    <span>{item.label}</span>
                  </label>
                ))}
              </fieldset>
              <div className="calm-search">
                <label htmlFor="home-research-query" className="sr-only">Research topic or question</label>
                <textarea id="home-research-query" rows={1} value={homeQuery} onChange={event => setHomeQuery(event.target.value)}
                  onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event); }}
                  maxLength={1000} placeholder="Type a research question or a topic" aria-describedby="home-mode-hint" />
                <button type="submit" className="calm-button is-primary">{mode.action} <Search size={18} aria-hidden="true" /></button>
              </div>
              <div className="calm-composer-actions">
                <p id="home-mode-hint" className="calm-note">{mode.hint}</p>
                <button type="button" className="calm-button home-ask" disabled={!eyraReady} onClick={openEyra}><Sparkles size={18} aria-hidden="true" /> Ask in EYRA</button>
              </div>
            </form>
            {!eyraReady && !capabilitiesLoading && <p className="calm-note" role="status">EYRA is currently unavailable. Research search remains accessible.</p>}
          </div>
          <ResearchConvergence items={recentItems} project={flowProject} />
        </div>
      </section>

      <nav className="home-thread" aria-label="Quick workspace actions">
        <ul>
          <li><Link to="/history"><strong>Searches</strong><span>{stageInfo.question}</span></Link></li>
          <li><Link to="/library"><strong>Library</strong><span>{stageInfo.sources}</span></Link></li>
          <li><Link to="/projects"><strong>Projects</strong><span>{stageInfo.project}</span></Link></li>
          <li><Link to="/life"><strong>Tasks</strong><span>{stageInfo.next}</span></Link></li>
          <li><Link to="/tools"><strong>All tools</strong><span>Write, study, plan</span></Link></li>
        </ul>
      </nav>

      <div className="home-body">
        {firstSession ? (
          <section className="home-start" aria-labelledby="start-heading">
            <h2 id="start-heading">Your first research thread</h2>
            <ol>
              <li><strong>Ask a research question.</strong> Type one above, or borrow an example.</li>
              <li><strong>Explore the evidence.</strong> Open the original records behind each result.</li>
              <li><strong>Save the first source into a project.</strong> Your decisions and next actions then stay with it.</li>
            </ol>
            <div className="home-start-actions">
              <button type="button" className="calm-button is-primary" onClick={() => document.getElementById('home-research-query')?.focus()}>Write my question</button>
              <Link className="calm-button" to="/projects?new=1">Create a project first</Link>
            </div>
            <h3>Example questions</h3>
            <ul className="home-rows">
              {EXAMPLE_QUESTIONS.map(question => (
                <li key={question}><button type="button" onClick={() => onSearch(question)}><Search size={18} aria-hidden="true" /><span className="calm-title">{question}</span></button></li>
              ))}
            </ul>
          </section>
        ) : (
          <>
            {loaded && ownerId && <FollowedTopics ownerId={ownerId} newsOnly />}
            {loaded && !profileError && (
              <div className="day-grid">
                <DayBoard ownerId={ownerId} tasks={tasks} tasksAvailable={!hasSourceWarning('tasks')} />
                {current && <NewPapers project={current} ownerId={ownerId} />}
              </div>
            )}
            {current ? (
              <section className="home-project" aria-labelledby="current-heading">
                <div className="home-project-head">
                  <div>
                    <p className="calm-kind">Your current project, {doneSteps} of {steps.length} steps done</p>
                    <h2 id="current-heading">{current.title || 'Untitled project'}</h2>
                  </div>
                  <Link className="calm-button is-primary home-project-go" to={nextStep.to}>{nextStep.action}</Link>
                </div>
                <ol>
                  {steps.map(step => (
                    <li key={step.label} data-done={step.done ? 'true' : 'false'}>
                      <Link to={step.to}><span aria-hidden="true" className="home-mark">{step.done ? '✓' : ''}</span><strong>{step.label}<span className="sr-only">{step.done ? ' (done)' : ' (to do)'}</span></strong><em>{step.info}</em></Link>
                    </li>
                  ))}
                </ol>
              </section>
            ) : loaded && !profileError && !hasSourceWarning('projects') && (
              <section className="home-project is-empty">
                <div className="home-project-head">
                  <div>
                    <h2>Give your research a home</h2>
                    <p>Keep the sources, your notes and your decision together in a project.</p>
                  </div>
                  <Link className="calm-button is-primary home-project-go" to="/projects?new=1">Create a project</Link>
                </div>
              </section>
            )}
            {loaded && ownerId && <FollowedTopics ownerId={ownerId} suggestion={String(searches[0]?.query || '').trim()} />}
            <section className="home-continue" aria-labelledby="workspace-heading">
              <h2 id="workspace-heading">Continue your research</h2>
              {!loaded ? (
                <p className="calm-state" role="status" aria-live="polite"><Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> Loading your workspace…</p>
              ) : profileError ? (
                <p className="calm-state" role="status" aria-live="polite">Your workspace could not be loaded. <button type="button" onClick={retryProfile} className="calm-link">Try again</button></p>
              ) : (
                <>
                  {unavailable.length > 0 && <p className="calm-state" role="status" aria-live="polite">Source unavailable: {unavailable.join(', ')}. <button type="button" onClick={retryProfile} className="calm-link">Try again</button></p>}
                  {recentItems.length > 0 ? (
                    <ul className="home-rows">
                      {recentItems.map(({ key, type, title, to, time, detail }) => {
                        const Icon = TYPE_ICONS[type];
                        return (
                          <li key={key}>
                            <Link to={to}>
                              <Icon size={20} aria-hidden="true" />
                              <span className="calm-title">{title}</span>
                              <span className="calm-kind">{[type, detail].filter(Boolean).join(', ')}</span>
                              {time !== null && <time className="calm-kind" dateTime={new Date(time).toISOString()}>{dateFormat.format(time)}</time>}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : unavailable.length === 0 && <p className="calm-state">No recent work yet. Your projects are under Projects.</p>}
                </>
              )}
            </section>
          </>
        )}
      </div>

      <section className="home-eyra" aria-labelledby="home-eyra-title">
        <div>
          <img src={`${import.meta.env.BASE_URL}brand/eyra-runtime-orb.webp`} alt="" width="96" height="96" />
          <h2 id="home-eyra-title">Think it through with EYRA</h2>
          <p>Start from one of these, then make it your own.</p>
          <Link to="/pricing">See what each plan includes</Link>
        </div>
        <ul>
          {EYRA_STARTERS.map(starter => (
            <li key={starter}><button type="button" disabled={!eyraReady} onClick={() => askEyra(starter)}><span>{starter}</span><ArrowRight size={22} aria-hidden="true" /></button></li>
          ))}
        </ul>
      </section>
      <p className="calm-note home-caution">Check original papers before drawing conclusions. EYRA may be unavailable, and its suggestions need researcher review.</p>
    </main>
  );
}
