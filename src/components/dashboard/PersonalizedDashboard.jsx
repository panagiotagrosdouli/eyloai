import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity, ArrowRight, BookOpen, CalendarDays, Check, ChevronRight,
  CirclePlus, Clock3, FolderOpen, GraduationCap, Layers3,
  NotebookPen, Search, Target, RefreshCw,
} from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { describeWorkspaceSourceFailures, loadWorkspaceDashboardSources, workspaceRecordHref, selectDashboardEvents, selectDashboardTasks, buildDashboardFocus } from '@/lib/workspace-dashboard.mjs';
import { calendarEventLabel } from '@/lib/calendar-domain.mjs';
import { useWorkspaceSyncRefresh } from '@/lib/use-workspace-sync-refresh';
import { suggestInterestTools } from '@/lib/adaptive-workspace.mjs';
import { DIRECTORY, toolHref } from '@/lib/product-directory.mjs';

/** @type {Array<[string, (ownerId: string, today: string) => Promise<any[]>]>} */
const SOURCES = [
  ['projects', (ownerId) => base44.entities.Project.list('-updated_date', 4, ownerId)],
  ['notes', (ownerId) => base44.entities.Note.list('-updated_date', 4, ownerId)],
  ['tasks', (ownerId, today) => base44.entities.LifeTask.filter({ due_date: today }, '-updated_date', 100, ownerId)],
  ['goals', (ownerId) => base44.entities.LifeGoal.filter({ area: 'study' }, '-updated_date', 4, ownerId)],
  ['events', (ownerId) => base44.entities.CalendarEvent.list('-updated_date', 1000, ownerId)],
  ['decks', (ownerId) => base44.entities.FlashcardDeck.list('-updated_date', 4, ownerId)],
  ['papers', (ownerId) => base44.entities.SavedPaper.list('-updated_date', 4, ownerId)],
  ['activity', (ownerId) => base44.entities.ActivityEvent.list('-created_date', 6, ownerId)],
];

const DASHBOARD_PRODUCT_CARDS = [
  { slug: 'notes', label: 'Notes', Icon: NotebookPen },
  { slug: 'life-tasks', label: 'Life', Icon: Target },
  { slug: 'study-planner', label: 'Study Planner', Icon: GraduationCap },
  { slug: 'calendar', label: 'Calendar', Icon: CalendarDays },
  { slug: 'flashcards', label: 'Flashcards', Icon: Layers3 },
  { slug: 'workspace-search', label: 'Universal Search', Icon: Search },
  { slug: 'activity', label: 'Activity History', Icon: Activity },
  { slug: 'library', label: 'Research Library', Icon: BookOpen },
].map(card => {
  const item = DIRECTORY.find(entry => entry.slug === card.slug);
  return item ? { ...card, href: toolHref(item) } : null;
}).filter(Boolean);

/** @param {Date} [date] */
function localDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

/** @param {string | number | Date} value @param {Intl.DateTimeFormatOptions} [options] */
function formatDate(value, options = { month: 'short', day: 'numeric' }) {
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, options).format(date);
}


function Section({ title, href, icon: Icon, empty, children, count, source, failedSources = [] }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Icon size={16} className="text-primary" aria-hidden="true" />{title}
          {!failedSources.includes(source) && typeof count === 'number' && <span className="text-xs font-normal text-muted-foreground">{count} shown</span>}
        </h2>
        <Link to={href} aria-label={`Open ${title}`} className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary hover:bg-secondary/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          Open <ArrowRight size={13} aria-hidden="true" />
        </Link>
      </div>
      {failedSources.includes(source) ? <p role="status" className="rounded-xl border border-border px-4 py-5 text-sm text-muted-foreground">This section could not be loaded. Retry to check your saved data.</p> : children || <div className="rounded-xl border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">{empty}</div>}
    </section>
  );
}

function ItemLink({ href, title, detail, done = false }) {
  return (
    <Link to={href} className="group flex min-h-12 items-center gap-3 rounded-lg px-2 py-2 hover:bg-secondary/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-secondary text-primary">
        {done ? <Check size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={'block truncate text-sm font-medium ' + (done ? 'text-muted-foreground line-through' : 'text-foreground')}>{title || 'Untitled'}</span>
        {detail && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{detail}</span>}
      </span>
    </Link>
  );
}

function EmptyAction({ children, href }) {
  return <div className="rounded-xl border border-dashed border-border px-4 py-5">
    <p className="text-sm text-muted-foreground">{children}</p>
    <Link to={href} className="mt-3 inline-flex min-h-9 items-center gap-2 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:opacity-90">
      <CirclePlus size={14} aria-hidden="true" /> Get started
    </Link>
  </div>;
}

export default function PersonalizedDashboard() {
  const { user } = useAuth();
  if (!user?.id) return null;
  return <OwnedDashboard key={user.id} ownerId={user.id} />;
}

function OwnedDashboard({ ownerId }) {
  const [attempt, setAttempt] = useState(0);
  /** @type {[Record<string, any[]>, React.Dispatch<React.SetStateAction<Record<string, any[]>>>]} */
  const [data, setData] = useState({});
  const [failed, setFailed] = useState([]);
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState(() => localDate());
  const [interestTools, setInterestTools] = useState([]);
  useWorkspaceSyncRefresh(ownerId, ['projects', 'notes', 'life_tasks', 'life_goals', 'calendar_events', 'study_flashcard_decks', 'saved_papers', 'activity_events'], () => setAttempt(value => value + 1));

  useEffect(() => {
    const timer = window.setInterval(() => setToday(localDate()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    setInterestTools([]);
    base44.auth.me().then(profile => {
      if (active && profile?.id === ownerId) {
        setInterestTools(suggestInterestTools(profile.research_interests).slice(0, 4));
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [ownerId, attempt]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setData({});
    setFailed([]);
    const controller = new AbortController();
    loadWorkspaceDashboardSources(SOURCES, { ownerId, today, signal: controller.signal }).then(({ data: next, failed: errors }) => {
      if (!active) return;
      setData(next);
      setFailed(errors);
      setLoading(false);
    });
    return () => { active = false; controller.abort(); };
  }, [ownerId, attempt, today]);

  const tasks = selectDashboardTasks(data.tasks || [], today);
  const events = selectDashboardEvents(data.events || []);
  const focus = buildDashboardFocus(data, failed, today);
  const hasFailures = failed.length > 0;

  return (
    <section className="eylo-page mx-auto max-w-7xl pt-0" aria-labelledby="personal-workspace-title">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eylo-eyebrow">Your saved work</p>
          <h2 id="personal-workspace-title" className="mt-1 text-xl font-semibold text-foreground">Workspace overview</h2>
        </div>
        <details className="relative">
          <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <CirclePlus size={16} aria-hidden="true" /> Create new
          </summary>
          <nav aria-label="Create new item" className="absolute right-0 z-20 mt-2 grid w-56 gap-1 rounded-xl border border-border bg-card p-2 shadow-lg">
            <Link className="rounded-lg px-3 py-2 text-sm hover:bg-secondary" to="/notes">Note</Link>
            <Link className="rounded-lg px-3 py-2 text-sm hover:bg-secondary" to="/projects?new=1">Project</Link>
            <Link className="rounded-lg px-3 py-2 text-sm hover:bg-secondary" to="/life">Task</Link>
            <Link className="rounded-lg px-3 py-2 text-sm hover:bg-secondary" to="/calendar">Calendar event</Link>
            <Link className="rounded-lg px-3 py-2 text-sm hover:bg-secondary" to="/flashcards">Flashcard deck</Link>
          </nav>
        </details>
      </header>
      <div className="mb-4 flex flex-wrap gap-2">
        <Link to="/workspace/search" className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-medium text-foreground hover:border-primary/40"><Search size={14} aria-hidden="true" /> Search my workspace</Link>
        <Link to="/activity" className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-medium text-foreground hover:border-primary/40"><Activity size={14} aria-hidden="true" /> Activity history</Link>
        <button type="button" disabled={loading} onClick={() => setAttempt(value => value + 1)} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-medium text-foreground hover:border-primary/40 disabled:opacity-50"><RefreshCw size={14} aria-hidden="true" /> Refresh workspace</button>
      </div>
      {hasFailures && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 px-4 py-3 text-sm text-destructive">
        <span>Some workspace records could not be loaded ({describeWorkspaceSourceFailures(failed)}). Available sections are shown; retry to refresh.</span>
        <button type="button" onClick={() => setAttempt(value => value + 1)} className="min-h-9 rounded-lg border border-destructive/30 px-3 text-xs font-semibold">Retry</button>
      </div>}

      {interestTools.length > 0 && <section aria-labelledby="dashboard-interest-tools-heading" className="mb-5 rounded-2xl border border-primary/15 bg-primary/[0.03] p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <p className="eylo-eyebrow">From your profile</p>
            <h2 id="dashboard-interest-tools-heading" className="mt-1 text-lg font-semibold">Tools for your interests</h2>
            <p className="mt-1 text-xs text-muted-foreground">Existing EYLO tools suggested from your declared interests.</p>
          </div>
          <Link to="/tools" className="text-sm font-semibold text-primary">Browse all tools</Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {interestTools.map(item => (
            <Link key={item.slug} to={toolHref(item)} className="group min-h-24 rounded-xl border border-border bg-background p-3 hover:border-primary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
              <span className="flex items-center justify-between gap-2 text-sm font-semibold text-foreground">{item.title}<ArrowRight size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" /></span>
              <span className="mt-2 block text-xs leading-5 text-muted-foreground">{item.description}</span>
            </Link>
          ))}
        </div>
      </section>}

      <section aria-labelledby="workspace-focus-heading" className="mb-5 rounded-2xl border border-primary/20 bg-card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="eylo-eyebrow">Daily focus</p>
            <h2 id="workspace-focus-heading" className="mt-1 text-lg font-semibold text-foreground">Focus today</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">Suggested from your loaded saved records, ordered by your task priorities. Not an AI-generated plan or a complete agenda.</p>
          </div>
          <time dateTime={today} className="text-xs text-muted-foreground">{today}</time>
        </div>
        {loading ? <p role="status" className="py-3 text-sm text-muted-foreground">Loading your focus…</p> : <>
          {focus.incomplete && <p role="status" className="mb-3 text-xs text-muted-foreground">Some focus sources are unavailable. Review the available records below or refresh the workspace.</p>}
          {focus.items.length ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {focus.items.map(item => {
              const Icon = item.kind === 'task' ? Target : item.kind === 'event' ? CalendarDays : FolderOpen;
              return <Link key={item.key} to={item.href} className="group flex min-h-24 flex-col gap-2 rounded-xl border border-border bg-background p-3 hover:border-primary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                <Icon size={17} className="text-primary" aria-hidden="true" />
                <span className="line-clamp-2 break-words text-sm font-semibold text-foreground">{item.title}</span>
                <span className="mt-auto flex items-center justify-between gap-2 text-xs text-muted-foreground">{item.detail}<ChevronRight size={14} className="shrink-0" aria-hidden="true" /></span>
              </Link>;
            })}
          </div> : <p className="rounded-xl border border-dashed border-border p-3 text-sm text-muted-foreground">No focus suggestions from the records currently available. <Link className="font-medium text-primary underline" to="/life">Open tasks</Link> or <Link className="font-medium text-primary underline" to="/calendar">check your calendar</Link>.</p>}
        </>}
      </section>
      <section aria-labelledby="continue-working-title" className="mb-6">
        <h2 id="continue-working-title" className="mb-3 text-lg font-semibold text-foreground">Continue working</h2>
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          <Section title="Recent projects" href="/projects" icon={FolderOpen} source="projects" failedSources={failed} empty="Your projects will appear here." count={loading ? undefined : (data.projects || []).length}>
            {loading ? <p role="status" className="py-4 text-sm text-muted-foreground">Loading projects…</p> : data.projects?.length ? <div className="divide-y divide-border">{data.projects.map(item => <ItemLink key={item.id} href={workspaceRecordHref('projects', item)} title={item.title} detail={item.updated_date ? 'Updated ' + formatDate(item.updated_date) : 'Project'} />)}</div> : <EmptyAction href="/projects?new=1">Create a project to keep your research together.</EmptyAction>}
          </Section>

          <Section title="Saved research" href="/library" icon={BookOpen} source="papers" failedSources={failed} empty="Save a paper to return to it here." count={loading ? undefined : (data.papers || []).length}>
            {loading ? <p role="status" className="py-4 text-sm text-muted-foreground">Loading saved research…</p> : data.papers?.length ? <div className="divide-y divide-border">{data.papers.map(item => <ItemLink key={item.id} href={workspaceRecordHref('papers', item)} title={item.title || item.name} detail={item.updated_date ? 'Saved ' + formatDate(item.updated_date) : 'Saved paper'} />)}</div> : <EmptyAction href="/search">Discover publications to save to your Library.</EmptyAction>}
          </Section>

          <Section title="Recent notes" href="/notes" icon={NotebookPen} source="notes" failedSources={failed} empty="Your saved notes will appear here." count={loading ? undefined : (data.notes || []).length}>
            {loading ? <p role="status" className="py-4 text-sm text-muted-foreground">Loading notes…</p> : data.notes?.length ? <div className="divide-y divide-border">{data.notes.map(item => <ItemLink key={item.id} href={workspaceRecordHref('notes', item)} title={item.title} detail={item.updated_date ? 'Edited ' + formatDate(item.updated_date) : 'Note'} />)}</div> : <EmptyAction href="/notes">Write your first note.</EmptyAction>}
          </Section>
        </div>
      </section>
      <section aria-labelledby="organize-workspace-title">
        <h2 id="organize-workspace-title" className="mb-3 text-lg font-semibold text-foreground">Plan and organize</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <Section title="Today's tasks" href="/life" icon={Target} source="tasks" failedSources={failed} empty="No tasks are due today." count={loading ? undefined : tasks.length}>
            {loading ? <p role="status" className="py-4 text-sm text-muted-foreground">Loading your tasks…</p> : tasks.length ? <div className="divide-y divide-border">{tasks.slice(0, 6).map(task => <ItemLink key={task.id} href={workspaceRecordHref('tasks', task)} title={task.title} detail={task.area === 'study' ? 'Study planner' : task.priority ? task.priority + ' priority' : 'Task'} />)}</div> : <EmptyAction href="/life">No open tasks are due today.</EmptyAction>}
          </Section>

          <Section title="Calendar" href="/calendar" icon={CalendarDays} source="events" failedSources={failed} empty="No upcoming events are saved." count={loading ? undefined : events.length}>
            {loading ? <p role="status" className="py-4 text-sm text-muted-foreground">Loading calendar…</p> : events.length ? <div className="divide-y divide-border">{events.map(event => <ItemLink key={event.id} href={workspaceRecordHref('events', event)} title={event.title} detail={calendarEventLabel(event)} />)}</div> : <EmptyAction href="/calendar">Add your first calendar event.</EmptyAction>}
          </Section>

          <Section title="Study planner" href="/study-planner" icon={GraduationCap} source="goals" failedSources={failed} empty="Your study tasks and goals will appear here." count={loading ? undefined : (data.goals || []).length}>
            {loading ? <p role="status" className="py-4 text-sm text-muted-foreground">Loading study goals…</p> : data.goals?.length ? <div className="divide-y divide-border">{data.goals.map(item => <ItemLink key={item.id} href={workspaceRecordHref('goals', item)} title={item.title} detail={item.area === 'study' ? 'Study goal' : 'Goal'} />)}</div> : <EmptyAction href="/study-planner">Plan a study session or goal.</EmptyAction>}
          </Section>

          <Section title="Flashcards" href="/flashcards" icon={Layers3} source="decks" failedSources={failed} empty="Your decks will appear here." count={loading ? undefined : (data.decks || []).length}>
            {loading ? <p role="status" className="py-4 text-sm text-muted-foreground">Loading decks…</p> : data.decks?.length ? <div className="divide-y divide-border">{data.decks.map(item => <ItemLink key={item.id} href={workspaceRecordHref('decks', item)} title={item.title} detail={item.course || 'Saved deck'} />)}</div> : <EmptyAction href="/flashcards">Create your first flashcard deck.</EmptyAction>}
          </Section>

          <Section title="Recent activity" href="/activity" icon={Clock3} source="activity" failedSources={failed} empty="New saved changes will appear here." count={loading ? undefined : (data.activity || []).length}>
            {loading ? <p role="status" className="py-4 text-sm text-muted-foreground">Loading activity…</p> : data.activity?.length ? <div className="divide-y divide-border">{data.activity.map(item => <ItemLink key={item.id} href={workspaceRecordHref('activity', item)} title={(item.action || 'Changed') + ' · ' + (item.entity_label || 'Workspace record')} detail={formatDate(item.created_date, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} />)}</div> : <EmptyAction href="/activity">Your recorded changes will be listed here.</EmptyAction>}
          </Section>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-border bg-card p-4 sm:p-5" aria-labelledby="products-heading">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div><p className="eylo-eyebrow">Workspace tools</p><h2 id="products-heading" className="mt-1 text-lg font-semibold">EYLO products</h2></div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {DASHBOARD_PRODUCT_CARDS.map(({ label, href, Icon }) => <Link key={label} to={href} className="flex min-h-12 items-center gap-3 rounded-xl border border-border px-3 text-sm font-medium hover:border-primary/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary hover:bg-secondary/30">
            <Icon size={16} className="text-primary" aria-hidden="true" />{label}<ChevronRight size={14} className="ml-auto text-muted-foreground" aria-hidden="true" />
          </Link>)}
        </div>
      </section>
    </section>
  );
}
