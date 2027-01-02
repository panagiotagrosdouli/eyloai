import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bookmark, FolderOpen, Loader2, Search, Sparkles } from 'lucide-react';
import { buildUserProfile } from '@/lib/second-brain';
import { getLocalGreeting } from '@/lib/local-greeting';
import { promiseWithTimeout } from '@/lib/promise-timeout';
import { useCapabilities } from '@/lib/capabilities';
import { useAuth } from '@/lib/AuthContext';
import { useAppCopy } from '@/hooks/useAppCopy';
import { visibleOwnerProfileState } from '@/lib/auth/owner-scoped-profile.mjs';
import { buildContinueItems, buildProjectSteps, countLabel } from '@/lib/home/workspace-summary.mjs';
import DayBoard, { NewPapers } from './DayBoard';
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
  { id: 'eyra', label: 'Ask EYRA', action: 'Ask in EYRA', needsText: true,
    hint: 'Opens EYRA with your question. EYRA can also look at your own papers, notes and tasks.' },
  { id: 'compare', label: 'Compare studies', action: 'Open review workspace',
    hint: 'Compare papers you have saved, side by side. Text typed here is not carried over.' },
  { id: 'project', label: 'Start a project', action: 'Create project',
    hint: 'Opens a new project with your question as its starting goal.' },
  { id: 'learn', label: 'Learn a topic', action: 'Explain with sources',
    hint: 'Searches with explanations aimed at a student. Without a topic it opens your courses.' },
];

// A new member starts from what they came to do.
const STARTS = [
  { title: 'I am writing a thesis or a paper', body: 'Create a project. Papers, notes, tasks and deadlines stay together in it.', action: 'Create a project', to: '/projects?new=1' },
  { title: 'I have an exam', body: 'Put your courses and exam dates in a plan, then review with flashcards.', action: 'Plan my study', to: '/study-planner' },
  { title: 'I am looking for a PhD', body: 'Search doctoral positions and find researchers in your field.', action: 'Find a PhD', to: '/find-phd' },
];

const counted = (count, one, many) => `${count} ${count === '1' ? one : many}`;
const TYPE_ICONS = { Project: FolderOpen, Paper: Bookmark, Search };

export default function EyraHome({ onSearch }) {
  const [profileState, setProfileState] = useState({ ownerId: null, data: null, loaded: false, error: false });
  const [homeQuery, setHomeQuery] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [modeId, setModeId] = useState('evidence');
  const navigate = useNavigate();
  const { copy, language } = useAppCopy();
  const dateFormat = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric' });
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
  const asksEyra = mode.id === 'eyra';
  const canSubmit = !mode.needsText || Boolean(query);

  const submit = event => {
    event.preventDefault();
    if (!canSubmit) { document.getElementById('home-research-query')?.focus(); return; }
    if (asksEyra) askEyra(query);
    else if (mode.id === 'compare') navigate('/literature-review');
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
  const askEyra = draft => window.dispatchEvent(new CustomEvent('eylo:open-eyra', { detail: { draft } }));
  const flowProject = current
    ? { kind: 'Your project', title: current.title || 'Untitled project', to: `/projects/${encodeURIComponent(current.id)}` }
    : { kind: 'Next', title: 'Turn it into a project', to: '/projects?new=1' };
  const doneSteps = steps.filter(step => step.done).length;

  return (
    <main className="eylo-home calm-home premium-personal-dashboard" aria-labelledby="home-title" lang={language}>
      <section className="home-stage">
        <div className="home-grid">
          <div className="home-main">
            <p className="calm-greeting">{greeting.greeting.replace(/^[^,.]+/, copy)}</p>
            <h1 id="home-title">{copy('What would you like to explore today?')}</h1>
            <form onSubmit={submit} className="calm-composer">
              <fieldset className="home-modes">
                <legend className="sr-only">{copy('Research mode')}</legend>
                {MODES.map(item => (
                  <label key={item.id}>
                    <input type="radio" name="research-mode" value={item.id} checked={item.id === mode.id} onChange={() => setModeId(item.id)} />
                    <span>{copy(item.label)}</span>
                  </label>
                ))}
              </fieldset>
              <div className="calm-search">
                <label htmlFor="home-research-query" className="sr-only">{copy('Research topic or question')}</label>
                <textarea id="home-research-query" rows={1} value={homeQuery} onChange={event => setHomeQuery(event.target.value)}
                  onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event); }}
                  maxLength={1000} placeholder={copy('Type a research question or a topic')} aria-describedby="home-mode-hint" />
                <button type="submit" className="calm-button is-primary" disabled={asksEyra && !eyraReady}>{copy(mode.action)} {asksEyra ? <Sparkles size={18} aria-hidden="true" /> : <Search size={18} aria-hidden="true" />}</button>
              </div>
              <p id="home-mode-hint" className="calm-note">{copy(mode.hint)}</p>
            </form>
            {!eyraReady && !capabilitiesLoading && <p className="calm-note" role="status">{copy('EYRA is currently unavailable. Research search remains accessible.')}</p>}
          </div>
          <ResearchConvergence items={recentItems} project={flowProject} />
        </div>
      </section>

      {!firstSession && <nav className="home-thread" aria-label="Quick workspace actions">
        <ul>
          <li><Link to="/history"><strong>{copy('Searches')}</strong><span>{copy(stageInfo.question)}</span></Link></li>
          <li><Link to="/library"><strong>{copy('Library')}</strong><span>{copy(stageInfo.sources)}</span></Link></li>
          <li><Link to="/projects"><strong>{copy('Projects')}</strong><span>{copy(stageInfo.project)}</span></Link></li>
          <li><Link to="/life"><strong>{copy('Tasks')}</strong><span>{copy(stageInfo.next)}</span></Link></li>
          <li><Link to="/tools"><strong>{copy('All tools')}</strong><span>{copy('Write, study, plan')}</span></Link></li>
        </ul>
      </nav>}

      <div className="home-body">
        {firstSession ? (
          <section className="home-start" aria-labelledby="start-heading">
            <h2 id="start-heading">{copy('Where do you want to start?')}</h2>
            <p>{copy('Choose one. You can change direction at any time.')}</p>
            <ul className="home-starts">
              <li>
                <h3>{copy('I have a question')}</h3>
                <p>{copy('Type it above. You get the studies, side by side, with links to the originals.')}</p>
                <button type="button" className="calm-button is-primary" onClick={() => { setModeId('evidence'); document.getElementById('home-research-query')?.focus(); }}>{copy('Write my question')}</button>
              </li>
              {STARTS.map(({ title, body, action, to }) => (
                <li key={to}>
                  <h3>{copy(title)}</h3>
                  <p>{copy(body)}</p>
                  <Link className="calm-button" to={to}>{copy(action)}</Link>
                </li>
              ))}
            </ul>
            <h3>{copy('Or try an example')}</h3>
            <ul className="home-rows">
              {EXAMPLE_QUESTIONS.map(question => (
                <li key={question}><button type="button" onClick={() => onSearch(question)}><Search size={18} aria-hidden="true" /><span className="calm-title">{question}</span></button></li>
              ))}
            </ul>
          </section>
        ) : (
          <>
            {current ? (
              <section className="home-project" aria-labelledby="current-heading">
                <div className="home-project-head">
                  <div>
                    <p className="calm-kind">{copy(`Your current project, ${doneSteps} of ${steps.length} steps done`)}</p>
                    <h2 id="current-heading">{current.title || copy('Untitled project')}</h2>
                  </div>
                  <Link className="calm-button is-primary home-project-go" to={nextStep.to}>{copy(nextStep.action)}</Link>
                </div>
                <ol>
                  {steps.map(step => (
                    <li key={step.label} data-done={step.done ? 'true' : 'false'}>
                      <Link to={step.to}><span aria-hidden="true" className="home-mark">{step.done ? '✓' : ''}</span><strong>{copy(step.label)}<span className="sr-only"> {copy(step.done ? '(done)' : '(to do)')}</span></strong><em>{copy(step.info)}</em></Link>
                    </li>
                  ))}
                </ol>
              </section>
            ) : loaded && !profileError && !hasSourceWarning('projects') && (
              <section className="home-project is-empty">
                <div className="home-project-head">
                  <div>
                    <h2>{copy('Give your research a home')}</h2>
                    <p>{copy('Keep the sources, your notes and your decision together in a project.')}</p>
                  </div>
                  <Link className="calm-button is-primary home-project-go" to="/projects?new=1">{copy('Create a project')}</Link>
                </div>
              </section>
            )}
            {loaded && !profileError && (
              <div className="day-grid">
                <DayBoard ownerId={ownerId} tasks={tasks} tasksAvailable={!hasSourceWarning('tasks')} />
                {current && <NewPapers project={current} ownerId={ownerId} />}
              </div>
            )}
            <section className="home-continue" aria-labelledby="workspace-heading">
              <h2 id="workspace-heading">{copy('Continue your research')}</h2>
              {!loaded ? (
                <p className="calm-state" role="status" aria-live="polite"><Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> {copy('Loading your workspace…')}</p>
              ) : profileError ? (
                <p className="calm-state" role="status" aria-live="polite">{copy('Your workspace could not be loaded.')} <button type="button" onClick={retryProfile} className="calm-link">{copy('Try again')}</button></p>
              ) : (
                <>
                  {unavailable.length > 0 && <p className="calm-state" role="status" aria-live="polite">{copy('Source unavailable:')} {unavailable.map(copy).join(', ')}. <button type="button" onClick={retryProfile} className="calm-link">{copy('Try again')}</button></p>}
                  {recentItems.length > 0 ? (
                    <ul className="home-rows">
                      {recentItems.map(({ key, type, title, to, time, detail }) => {
                        const Icon = TYPE_ICONS[type];
                        return (
                          <li key={key}>
                            <Link to={to}>
                              <Icon size={20} aria-hidden="true" />
                              <span className="calm-title">{title}</span>
                              <span className="calm-kind">{[type, ...String(detail || '').split(', ')].filter(Boolean).map(copy).join(', ')}</span>
                              {time !== null && <time className="calm-kind" dateTime={new Date(time).toISOString()}>{dateFormat.format(time)}</time>}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : unavailable.length === 0 && <p className="calm-state">{copy('No recent work yet. Your projects are under Projects.')}</p>}
                </>
              )}
            </section>
          </>
        )}
      </div>

      <section className="home-eyra" aria-labelledby="home-eyra-title">
        <div>
          <img src={`${import.meta.env.BASE_URL}brand/eyra-runtime-orb.webp`} alt="" width="96" height="96" />
          <h2 id="home-eyra-title">{copy('Think it through with EYRA')}</h2>
          <p>{copy('Start from one of these, then make it your own.')}</p>
          <Link to="/pricing">{copy('See what each plan includes')}</Link>
        </div>
        <ul>
          {EYRA_STARTERS.map(starter => (
            <li key={starter}><button type="button" disabled={!eyraReady} onClick={() => askEyra(copy(starter))}><span>{copy(starter)}</span><ArrowRight size={22} aria-hidden="true" /></button></li>
          ))}
        </ul>
      </section>
      <p className="calm-note home-caution">{copy('Check original papers before drawing conclusions. EYRA may be unavailable, and its suggestions need researcher review.')}</p>
    </main>
  );
}
