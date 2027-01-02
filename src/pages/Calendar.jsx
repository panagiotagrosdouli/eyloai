import CalendarInterchange from '@/components/calendar/CalendarInterchange.jsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { datesInMonth } from '@/lib/home/day-board.mjs';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Save, Trash2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { useWorkspaceSyncRefresh } from '@/lib/use-workspace-sync-refresh';
import { toLocalInput, changeCalendarMode, calendarDraftPayload, eventsForMonth, nextCalendarOccurrence, eventOccursOnDay, calendarEventLabel, loadExactCalendarEvent, calendarEventViewDate, CALENDAR_TARGET_ERROR } from '@/lib/calendar-domain.mjs';

const EMPTY = { title: '', description: '', start_at: '', end_at: '', reminder_at: '', recurrence: 'none', project_id: '', all_day: false };
const copy = item => ({ ...EMPTY, ...(item || {}), start_at: item?.all_day ? item.start_at?.slice(0, 10) || '' : toLocalInput(item?.start_at), end_at: item?.all_day ? item.end_at?.slice(0, 10) || '' : toLocalInput(item?.end_at), reminder_at: toLocalInput(item?.reminder_at) });
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);


function defaultEditor(from = new Date()) {
  const start = new Date(from);
  start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15, 0, 0);
  const end = new Date(start.getTime() + 60 * 60_000);
  const local = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  return { ...EMPTY, start_at: local(start), end_at: local(end) };
}

export default function Calendar() {
  const { user } = useAuth();
  if (!user?.id) return <div className="eylo-page">Sign in to open your private calendar.</div>;
  return <OwnedCalendar key={user.id} user={user} />;
}

function OwnedCalendar({ user }) {
  const owner = useRef(user?.id || null);
  const operationRef = useRef(null);
  const loadEpoch = useRef(0);
  const [params, setParams] = useSearchParams();
  const focusId = params.get('focus') || '';
  const focusedEventRef = useRef('');
  const targetLoadingRef = useRef(false);
  const [loadingTarget, setLoadingTarget] = useState(false);
  const [focusAttempt, setFocusAttempt] = useState(0);
  const [events, setEvents] = useState([]);
  const [projects, setProjects] = useState([]);
  const [dated, setDated] = useState({ tasks: [], meetings: [] });
  const [selected, setSelected] = useState(null);
  const [editor, setEditor] = useState(() => defaultEditor());
  const [baseline, setBaseline] = useState(() => defaultEditor());
  const [viewDate, setViewDate] = useState(() => new Date());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const dirty = !equal(editor, baseline);

  useWorkspaceSyncRefresh(user?.id, ['calendar_events', 'projects', 'life_tasks', 'meetings'], () => {
    if (dirty || saving) {
      setNotice('Workspace data changed in another tab. Your unsaved event remains here; reload before saving.');
      return;
    }
    void load(owner.current);
  });

  const load = async (ownerId = owner.current) => {
    if (!ownerId || ownerId !== owner.current || operationRef.current || targetLoadingRef.current) return;
    const epoch = ++loadEpoch.current;
    setLoading(true); setError('');
    const [eventResult, projectResult, taskResult, meetingResult] = await Promise.allSettled([
      base44.entities.CalendarEvent.list('-updated_date', 1000, ownerId),
      base44.entities.Project.list('-updated_date', 1000, ownerId),
      base44.entities.LifeTask.list('-updated_date', 1000, ownerId),
      base44.entities.Meeting.list('-date', 1000, ownerId),
    ]);
    if (ownerId !== owner.current || epoch !== loadEpoch.current) return;
    if (eventResult.status === 'fulfilled') setEvents(eventResult.value.sort((a, b) => a.start_at.localeCompare(b.start_at)));
    else setError('Calendar could not be loaded. Check your connection and retry.');
    if (projectResult.status === 'fulfilled') setProjects(projectResult.value);
    else setNotice('Projects could not be loaded. Existing events remain available.');
    setDated({ tasks: taskResult.status === 'fulfilled' ? taskResult.value : [], meetings: meetingResult.status === 'fulfilled' ? meetingResult.value : [] });
    if (taskResult.status === 'rejected' || meetingResult.status === 'rejected') setNotice('Task deadlines or meetings could not be loaded. Your events are complete.');
    setLoading(false);
  };

  useEffect(() => {
    loadEpoch.current += 1;
    owner.current = user?.id || null;
    focusedEventRef.current = '';
    operationRef.current = null;
    setSaving(false);
    setEvents([]); setProjects([]); setDated({ tasks: [], meetings: [] }); setSelected(null); setEditor(defaultEditor()); setBaseline(defaultEditor());
    setError(''); setNotice('');
    if (user?.id) void load(user.id); else setLoading(false);
    return () => { owner.current = null; loadEpoch.current += 1; operationRef.current = null; };
  }, [user?.id]);

  const monthEvents = useMemo(() => eventsForMonth(events, viewDate.getFullYear(), viewDate.getMonth()), [events, viewDate]);
  const monthDates = useMemo(() => datesInMonth(dated, viewDate.getFullYear(), viewDate.getMonth()), [dated, viewDate]);
  const startMonth = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1).getDay();
  const days = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 0).getDate();
  const projectMap = useMemo(() => new Map(projects.map(project => [project.id, project])), [projects]);

  const clearFocus = () => {
    focusedEventRef.current = '';
    if (!focusId) return;
    const next = new URLSearchParams(params);
    next.delete('focus');
    setParams(next, { replace: true });
  };
  const create = (day = 0) => {
    if (operationRef.current || loading || targetLoadingRef.current) return;
    if (dirty && !window.confirm('Discard unsaved event changes?')) return;
    clearFocus();
    const value = day ? defaultEditor(new Date(viewDate.getFullYear(), viewDate.getMonth(), day, 9)) : defaultEditor(); setSelected(null); setEditor(value); setBaseline(value); setError(''); setNotice('New event. Save to add it to your calendar.');
  };
  const choose = event => {
    if (operationRef.current || loading || targetLoadingRef.current) return;
    if (dirty && !window.confirm('Discard unsaved event changes?')) return;
    clearFocus();
    const value = copy(event); setSelected(event); setEditor(value); setBaseline(value); setError(''); setNotice('');
  };
  useEffect(() => {
    if (!focusId) {
      focusedEventRef.current = '';
      setLoadingTarget(false);
      return;
    }
    if (loading || saving || operationRef.current || dirty || !user?.id || focusedEventRef.current === focusId) {
      setLoadingTarget(false);
      return;
    }
    const ownerId = owner.current;
    let active = true;
    targetLoadingRef.current = true;
    setLoadingTarget(true);
    setError('');
    void loadExactCalendarEvent({ repository: base44.entities.CalendarEvent, id: focusId, ownerId }).then(event => {
      if (!active || ownerId !== owner.current || operationRef.current) return;
      focusedEventRef.current = focusId;
      setEvents(current => [...current.filter(item => item.id !== event.id), event].sort((a, b) => a.start_at.localeCompare(b.start_at)));
      const value = copy(event);
      setSelected(event); setEditor(value); setBaseline(value);
      setViewDate(calendarEventViewDate(event));
      setNotice('Opened the requested calendar event.');
    }).catch(() => {
      if (!active || ownerId !== owner.current) return;
      focusedEventRef.current = focusId;
      const value = defaultEditor();
      setSelected(null); setEditor(value); setBaseline(value); setNotice('');
      setError(CALENDAR_TARGET_ERROR);
    }).finally(() => {
      if (active && ownerId === owner.current) {
        targetLoadingRef.current = false;
        setLoadingTarget(false);
      }
    });
    return () => { active = false; targetLoadingRef.current = false; };
  }, [focusId, loading, saving, dirty, user?.id, focusAttempt]);
  const reload = () => {
    if (operationRef.current || targetLoadingRef.current || loading) return;
    focusedEventRef.current = '';
    setFocusAttempt(value => value + 1);
    void load();
  };
  const save = async e => {
    e.preventDefault(); const userId = owner.current; if (!userId || operationRef.current || loading || targetLoadingRef.current || !dirty) return;
    const operation = {};
    operationRef.current = operation;
    setSaving(true); setError(''); setNotice('');
    try {
      const payload = calendarDraftPayload(editor, selected);
      const project = projectMap.get(payload.project_id);
      const data = { ...payload, project_title: project?.title || (selected?.project_id === payload.project_id ? selected?.project_title || '' : '') };
      const saved = selected ? await base44.entities.CalendarEvent.updateIfUnchanged(selected.id, data, selected.updated_date, userId) : await base44.entities.CalendarEvent.create(data, userId);
      if (userId !== owner.current || operationRef.current !== operation) return;
      if (typeof saved?.id !== 'string' || !saved.id || (selected && saved.id !== selected.id)
        || saved.user_id !== userId || !Number.isFinite(Date.parse(saved.updated_date))
        || Object.keys(data).some(key => data[key] !== saved[key])) throw new Error('Event save could not be confirmed. Your edits are still here.');
      setEvents(current => [...current.filter(item => item.id !== saved.id), saved].sort((a, b) => a.start_at.localeCompare(b.start_at)));
      setViewDate(calendarEventViewDate(saved));
      const value = copy(saved); setSelected(saved); setEditor(value); setBaseline(value); setNotice('Event saved.');
    } catch (saveError) {
      if (userId === owner.current) setError(saveError?.code === 'ENTITY_CONFLICT' ? 'This event changed in another tab. Reload before saving.' : saveError?.message || 'Event could not be saved. Your edits are still here.');
    } finally { if (operationRef.current === operation) { operationRef.current = null; setSaving(false); } }
  };
  const remove = async () => {
    if (operationRef.current || loading || dirty || !selected || targetLoadingRef.current || !window.confirm(`Delete “${selected.title}”?`)) return;
    const userId = owner.current;
    if (!userId) return;
    const operation = {}; operationRef.current = operation; setSaving(true);
    try { const receipt = await base44.entities.CalendarEvent.delete(selected.id, userId); if (userId !== owner.current || operationRef.current !== operation) return; if (receipt?.id !== selected.id) throw new Error('Event deletion could not be confirmed.'); setEvents(items => items.filter(item => item.id !== selected.id)); clearFocus(); const value = defaultEditor(); setSelected(null); setEditor(value); setBaseline(value); setNotice('Event deleted.'); }
    catch (removeError) { if (operationRef.current === operation) setError(removeError?.message || 'Event could not be deleted.'); }
    finally { if (operationRef.current === operation) { operationRef.current = null; setSaving(false); } }
  };
  const scheduleNext = async () => {
    if (operationRef.current || loading || dirty || !selected || targetLoadingRef.current || selected.recurrence === 'none') return;
    const userId = owner.current; if (!userId) return;
    const operation = {}; operationRef.current = operation; setSaving(true); setError('');
    try {
      const payload = nextCalendarOccurrence(selected);
      const next = await base44.entities.CalendarEvent.create(payload, userId);
      if (userId !== owner.current || operationRef.current !== operation) return;
      if (typeof next?.id !== 'string' || !next.id || next.id === selected.id || next.user_id !== userId
        || !Number.isFinite(Date.parse(next.updated_date))
        || Object.keys(payload).some(key => payload[key] !== next[key])) throw new Error('Next occurrence could not be confirmed. Check your calendar before retrying.');
      setEvents(items => [...items.filter(item => item.id !== next.id), next].sort((a, b) => a.start_at.localeCompare(b.start_at)));
      clearFocus();
      const value = copy(next); setSelected(next); setEditor(value); setBaseline(value);
      setViewDate(calendarEventViewDate(next));
      setNotice('Next occurrence added to your calendar.');
    } catch (nextError) { if (operationRef.current === operation) setError(nextError?.message || 'Next occurrence could not be created.'); }
    finally { if (operationRef.current === operation) { operationRef.current = null; setSaving(false); } }
  };

  return <div className="eylo-page premium-calendar-page max-w-7xl">
    <header className="mb-10 flex flex-wrap items-start justify-between gap-4"><div><p className="eylo-eyebrow">Personal workspace</p><h1 className="eylo-page-heading">Calendar</h1><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Events, deadlines and meetings together. External calendar sync is not connected.</p></div><button type="button" onClick={() => create()} disabled={loading || saving || loadingTarget} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><Plus size={16} aria-hidden="true"/>New event</button></header>
    {error && <div role="alert" className="mb-4 flex justify-between gap-3 rounded-lg border border-destructive/30 px-4 py-3 text-sm text-destructive"><span>{error}</span><button type="button" onClick={reload} disabled={saving || loading || loadingTarget} className="underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Reload</button></div>}
    {events.length >= 1000 && <p role="status" className="mb-4 text-xs text-muted-foreground">Showing up to 1,000 recently updated events. Calendar coverage may be incomplete.</p>}
    {loadingTarget && <p role="status" aria-live="polite" className="mb-4 text-sm text-muted-foreground">Opening requested event…</p>}
    {focusId && dirty && focusedEventRef.current !== focusId && <p role="status" className="mb-4 text-sm text-muted-foreground">Finish or discard unsaved edits before opening a linked event.</p>}
    {notice && <p role="status" aria-live="polite" className="mb-4 text-sm text-muted-foreground">{notice}</p>}
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)]">
      <section className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm" aria-label="Monthly calendar">
        <div className="mb-4 flex items-center justify-between"><button type="button" aria-label="Previous month" onClick={() => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1))} className="grid h-9 w-9 place-items-center rounded-lg border border-border focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><ChevronLeft size={17} aria-hidden="true"/></button><h2 className="font-semibold">{new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(viewDate)}</h2><button type="button" aria-label="Next month" onClick={() => setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1))} className="grid h-9 w-9 place-items-center rounded-lg border border-border"><ChevronRight size={17} aria-hidden="true"/></button></div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day => <div key={day} className="py-2">{day}</div>)}</div>
        <div className="grid grid-cols-7 gap-1">{Array.from({ length: startMonth }, (_, i) => <span key={`empty-${i}`} aria-hidden="true"/>)}{Array.from({ length: days }, (_, i) => { const day = i + 1; const count = monthEvents.filter(event => eventOccursOnDay(event, viewDate.getFullYear(), viewDate.getMonth(), day)).length; const due = monthDates.filter(item => Number(item.day.slice(8)) === day).length; return <button key={day} type="button" onClick={() => { const event = monthEvents.find(item => eventOccursOnDay(item, viewDate.getFullYear(), viewDate.getMonth(), day)); if (event) choose(event); else create(day); }} aria-label={`${day}, ${count} events${due ? `, ${due} due` : ''}`} className={`min-h-14 rounded-xl border text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${count ? 'border-primary/30 bg-primary/5 font-semibold text-primary' : 'border-transparent hover:border-border'}`}>{day}{count > 0 && <span className="block text-[10px]">{count} event{count === 1 ? '' : 's'}</span>}{due > 0 && <span className="block text-[11px] text-foreground">{due} due</span>}</button>; })}</div>
        <CalendarInterchange events={monthEvents} owner={user.id} disabled={loading || saving || loadingTarget || Boolean(error)} />
        <h2 className="mb-3 mt-6 flex items-center gap-2 text-sm font-semibold"><CalendarDays size={15} aria-hidden="true"/>Events this month ({monthEvents.length})</h2>
        {loading ? <p role="status" className="py-5 text-center text-sm text-muted-foreground">Loading events…</p> : monthEvents.length ? <ul className="space-y-2">{monthEvents.map(event => <li key={event.id}><button type="button" onClick={() => choose(event)} className={`w-full rounded-xl border p-3.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${selected?.id === event.id ? 'border-primary/40 bg-primary/5' : 'border-border hover:bg-secondary/50'}`}><span className="font-medium">{event.title}</span><span className="mt-1 block text-xs text-muted-foreground">{calendarEventLabel(event)} · {event.project_title || 'Personal'}</span></button></li>)}</ul> : <p className="py-5 text-center text-sm text-muted-foreground">No events in this month.</p>}
        <h2 className="mb-3 mt-6 text-sm font-semibold">Deadlines and meetings this month ({monthDates.length})</h2>
        {monthDates.length ? <ul className="border-t border-border">{monthDates.map(item => <li key={item.key} className="border-b border-border"><Link to={item.to} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 py-2 text-sm hover:underline"><span className={`min-w-0 break-words font-medium ${item.done ? 'text-muted-foreground line-through' : ''}`}>{item.title}</span><span className="text-muted-foreground">{[item.kind, Number(item.day.slice(8)), item.time].filter(Boolean).join(', ')}</span></Link></li>)}</ul> : !loading && <p className="text-sm text-muted-foreground">Tasks with a due date and planned meetings appear here by themselves.</p>}
      </section>
      <form onSubmit={save} className="space-y-4 rounded-2xl border border-border/80 bg-card p-5 shadow-sm">
        <h2 className="text-sm font-semibold">{selected ? 'Edit event' : 'New event'}</h2>
        <fieldset disabled={saving || loading || loadingTarget} className="min-w-0 space-y-4">
        <label className="block text-xs font-medium">Title<input required maxLength={160} value={editor.title} onChange={e => setEditor(v => ({ ...v, title: e.target.value }))} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 text-base sm:text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"/></label>
        <label className="block text-xs font-medium">Description<textarea maxLength={4000} rows={3} value={editor.description} onChange={e => setEditor(v => ({ ...v, description: e.target.value }))} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 py-2 text-base sm:text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"/></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" checked={editor.all_day} onChange={e => { const checked = e.target.checked; setEditor(v => changeCalendarMode(v, checked)); }}/>All-day event</label>
        {editor.all_day && <p className="text-xs text-muted-foreground">Dates stay the same in every timezone. The end date is exclusive: for a one-day event, choose the following day as the end.</p>}
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium">Starts<input type={editor.all_day ? "date" : "datetime-local"} required value={editor.start_at} onChange={e => setEditor(v => ({ ...v, start_at: e.target.value }))} className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-2 text-base sm:text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"/></label><label className="text-xs font-medium">Ends<input type={editor.all_day ? "date" : "datetime-local"} required value={editor.end_at} onChange={e => setEditor(v => ({ ...v, end_at: e.target.value }))} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"/></label></div>
        <label className="block text-xs font-medium">Reminder time<input type="datetime-local" value={editor.reminder_at} onChange={e => setEditor(v => ({ ...v, reminder_at: e.target.value }))} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"/><span className="mt-1 block font-normal text-muted-foreground">Stored on the event; delivery is not configured.</span></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium">Repeat<select value={editor.recurrence} onChange={e => setEditor(v => ({ ...v, recurrence: e.target.value }))} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"><option value="none">Does not repeat</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></label><label className="text-xs font-medium">Project<select value={editor.project_id || ''} onChange={e => setEditor(v => ({ ...v, project_id: e.target.value }))} className="mt-1 min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"><option value="">No project</option>{editor.project_id && !projectMap.has(editor.project_id) && <option value={editor.project_id}>{selected?.project_title || "Linked project"} (unavailable)</option>}{projects.map(project => <option key={project.id} value={project.id}>{project.title || 'Untitled project'}</option>)}</select></label></div>
        <div className="flex flex-wrap gap-2"><button type="submit" disabled={saving || !dirty} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><Save size={15} aria-hidden="true"/>{saving ? 'Saving…' : 'Save event'}</button>{selected && <><button type="button" onClick={() => void scheduleNext()} disabled={saving || dirty || selected.recurrence === 'none'} className="min-h-10 rounded-lg border border-border px-3 text-sm disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Add next occurrence</button><button type="button" onClick={() => void remove()} disabled={saving || dirty} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-destructive/30 px-3 text-sm text-destructive focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><Trash2 size={15} aria-hidden="true"/>Delete</button></>}</div>
        {selected && selected.recurrence !== 'none' && <p className="text-xs text-muted-foreground">Add the next occurrence manually at the same local start time (or floating all-day date), with the original duration. Reminders are not copied.</p>}
        {selected && dirty && <p className="text-xs text-muted-foreground">Save or discard your edits before deleting or adding the next occurrence.</p>}
        </fieldset>
      </form>
    </div>
  </div>;
}

