import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Flame, Save, Trash2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { useWorkspaceSyncRefresh } from '@/lib/use-workspace-sync-refresh';
import { canRecordHabitOccurrence, habitOccurrenceState, normalizeLifeTask, summarizeHabits } from '@/lib/life-domain.mjs';

function todayLocal() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function dateLabel(value) {
  if (!value) return 'No date set';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? 'Invalid date' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export default function Habits() {
  const { user } = useAuth();
  if (!user?.id) return <div className="eylo-page">Sign in to open your private habits.</div>;
  return <OwnedHabits key={user.id} user={user} />;
}

function OwnedHabits({ user }) {
  const ownerRef = useRef(user?.id || null);
  const operationRef = useRef(null);
  const loadGeneration = useRef(0);
  const loadingRef = useRef(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [loadedOwner, setLoadedOwner] = useState(null);
  const [today, setToday] = useState(todayLocal);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [frequency, setFrequency] = useState('daily');
  const [startDate, setStartDate] = useState(todayLocal);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useWorkspaceSyncRefresh(user?.id, ['life_tasks'], () => {
    if (!saving && !operationRef.current) void load(ownerRef.current);
  });

  const load = async (ownerId = ownerRef.current) => {
    if (!ownerId || ownerId !== ownerRef.current || operationRef.current || loadingRef.current) return;
    const generation = ++loadGeneration.current;
    loadingRef.current = true;
    setLoading(true);
    setError('');
    try {
      const result = await base44.entities.LifeTask.filter({ kind: 'habit' }, '-updated_date', 1000, ownerId);
      if (ownerId === ownerRef.current && generation === loadGeneration.current) { setTasks(result); setLoadedOwner(ownerId); setNeedsReload(false); }
    } catch {
      if (ownerId === ownerRef.current && generation === loadGeneration.current) { setNeedsReload(true); setError('Habits could not be loaded. Check your connection and retry.'); }
    } finally {
      if (ownerId === ownerRef.current && generation === loadGeneration.current) { loadingRef.current = false; setLoading(false); }
    }
  };

  useEffect(() => {
    ownerRef.current = user?.id || null;
    operationRef.current = null; setSaving(false);
    setTasks([]);
    setLoadedOwner(null);
    setTitle('');
    setDescription('');
    setError('');
    setNotice('');
    if (user?.id) void load(user.id);
    else setLoading(false);
    return () => { ownerRef.current = null; loadGeneration.current += 1; loadingRef.current = false; operationRef.current = null; };
  }, [user?.id]);

  useEffect(() => {
    const timer = setInterval(() => setToday(todayLocal()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const habits = useMemo(() => loadedOwner === user?.id ? summarizeHabits(tasks, today) : [], [tasks, today, loadedOwner, user?.id]);
  const completedToday = habits.filter(habit => habit.completedDates.includes(today)).length;
  const totalCheckins = habits.reduce((sum, habit) => sum + habit.completedCount, 0);

  const createHabit = async event => {
    event.preventDefault();
    const ownerId = ownerRef.current;
    if (!ownerId || loadedOwner !== ownerId || operationRef.current || loadingRef.current || needsReload) return;
    const operation = {}; operationRef.current = operation;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const habit = normalizeLifeTask({
        title, description, area: 'personal', kind: 'habit', status: 'todo', priority: 'normal',
        recurrence: frequency, due_date: startDate,
      });
      const created = await base44.entities.LifeTask.create(habit, ownerId);
      if (ownerId !== ownerRef.current) return;
      if (!created?.id || created.kind !== 'habit') throw new Error('Habit creation could not be confirmed. Reload before retrying.');
      setTasks(current => [...current.filter(item => item.id !== created.id), created]);
      setTitle('');
      setDescription('');
      setNotice('Habit saved. Check it off to record a completion and schedule the next occurrence.');
    } catch (createError) {
      if (ownerId === ownerRef.current) { setNeedsReload(true); setError(createError?.message || 'The habit could not be saved. Your draft is still here.'); }
    } finally {
      if (operationRef.current === operation) { operationRef.current = null; setSaving(false); }
    }
  };

  const completeHabit = async habit => {
    const ownerId = ownerRef.current;
    const current = habit.current;
    if (!ownerId || !current || loadedOwner !== ownerId || operationRef.current || loadingRef.current || needsReload) return;
    if (!canRecordHabitOccurrence(current, todayLocal())) {
      setError('A check-in can only be recorded for today or an earlier scheduled date.');
      return;
    }
    const operation = {}; operationRef.current = operation; setSaving(true);
    setError('');
    try {
      const { completed, next } = await base44.entities.LifeTask.completeRecurrence(current.id, current.updated_date, ownerId);
      if (ownerId !== ownerRef.current) return;
      setTasks(old => [...old.filter(item => item.id !== completed.id && item.id !== next?.id), completed, ...(next ? [next] : [])]);
      setNotice(current.status === 'done'
        ? (next ? `Next check-in scheduled for ${dateLabel(next.due_date)}.` : 'Habit completion confirmed.')
        : (next ? `Recorded for ${dateLabel(completed.due_date)}. Next check-in is ${dateLabel(next.due_date)}.` : `Recorded for ${dateLabel(completed.due_date)}.`));
    } catch (completeError) {
      if (ownerId === ownerRef.current) { setNeedsReload(true); setError(completeError?.code === 'ENTITY_CONFLICT'
        ? 'This habit changed in another tab. Reload before checking it off.'
        : 'Habit completion or next occurrence could not be confirmed. Reload before retrying.'); }
    } finally { if (operationRef.current === operation) { operationRef.current = null; setSaving(false); } }
  };

  const deleteHabit = async habit => {
    if (operationRef.current || loadingRef.current || loading || needsReload) return;
    if (tasks.length >= 1000) {
      setError('Habit deletion is unavailable while older occurrences may be unloaded. No occurrences were deleted.');
      return;
    }
    if (!window.confirm(`Delete “${habit.title}” and its ${habit.occurrences.length} saved occurrences?`)) return;
    const ownerId = ownerRef.current;
    if (!ownerId || loadedOwner !== ownerId) return;
    const operation = {}; operationRef.current = operation; setSaving(true);
    setError(''); setNotice('');
    let confirmedCount = 0;
    try {
      for (const occurrence of habit.occurrences) {
        if (ownerId !== ownerRef.current || operationRef.current !== operation) return;
        const receipt = await base44.entities.LifeTask.delete(occurrence.id, ownerId);
        if (ownerId !== ownerRef.current || operationRef.current !== operation) return;
        if (receipt?.id !== occurrence.id) throw new Error('Deletion receipt could not be verified.');
        confirmedCount += 1;
        setTasks(current => current.filter(item => item.id !== occurrence.id));
      }
      setTasks(current => current.filter(item => !habit.occurrences.some(occurrence => occurrence.id === item.id)));
      setNotice(`Deleted “${habit.title}” and its saved occurrences.`);
    } catch (deleteError) {
      if (ownerId === ownerRef.current) {
        setNeedsReload(true);
        setError(`Deletion stopped after ${confirmedCount} confirmed occurrence(s). Reload before retrying; other deletions may be unconfirmed. ${deleteError?.message || ''}`);
      }
    } finally { if (operationRef.current === operation) { operationRef.current = null; setSaving(false); } }
  };

  return (
    <div className="eylo-page max-w-7xl">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4"><div><p className="eylo-eyebrow">Personal organization</p><h1 className="eylo-page-heading">Habits</h1><p className="mt-1 max-w-2xl text-sm text-muted-foreground">Track daily or weekly routines from real check-ins. Streaks count only saved completions.</p></div><Link to="/life" className="inline-flex min-h-10 items-center rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary">Open Life tasks</Link></header>

      <div className="mb-5 grid gap-3 sm:grid-cols-3" aria-label="Habit summary"><div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Habits</p><p className="mt-2 text-2xl font-semibold tabular-nums">{habits.length}</p></div><div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Checked in today</p><p className="mt-2 text-2xl font-semibold tabular-nums">{completedToday}</p></div><div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Loaded check-ins</p><p className="mt-2 text-2xl font-semibold tabular-nums">{totalCheckins}</p></div></div>
      {tasks.length >= 1000 && loadedOwner === user?.id && <p role="status" className="mb-4 text-xs text-muted-foreground">Showing the latest 1,000 saved occurrences. Older history is not loaded, so counts and streaks may be incomplete. Habit deletion is disabled until complete history can be loaded.</p>}
      {error && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"><span>{error}</span><button type="button" onClick={() => void load()} disabled={saving || loading} className="font-semibold underline">Retry</button></div>}
      {notice && <p role="status" className="mb-4 text-sm text-muted-foreground">{notice}</p>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.8fr)]">
        <section className="rounded-xl border border-border bg-card p-4" aria-labelledby="habit-list-heading"><h2 id="habit-list-heading" className="mb-4 text-sm font-semibold">Your routines <span className="font-normal text-muted-foreground">({habits.length})</span></h2>
          {loading ? <p role="status" className="py-6 text-center text-sm text-muted-foreground">Loading habits…</p>
            : habits.length ? <ul className="space-y-3">{habits.map(habit => {
              const checkedToday = habit.completedDates.includes(today);
              const needsScheduleRetry = habit.current?.status === 'done' && !habit.occurrences.some(item => item.status !== 'done');
              return <li key={habit.id} className="rounded-xl border border-border p-4"><div className="flex items-start gap-3"><button type="button" onClick={() => void completeHabit(habit)} disabled={saving || loading || needsReload || (checkedToday && !needsScheduleRetry) || !habit.current || !canRecordHabitOccurrence(habit.current, today)} aria-label={`${needsScheduleRetry ? 'Retry scheduling' : 'Check in'} for ${habit.title}`} className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-primary/40 text-primary hover:bg-primary/10 disabled:bg-primary disabled:text-primary-foreground">{checkedToday || habit.current?.status === 'done' ? <Check size={15} /> : <span className="text-[10px]">✓</span>}</button><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="truncate text-sm font-semibold">{habit.title}</h3><button type="button" onClick={() => void deleteHabit(habit)} disabled={saving || loading || needsReload || tasks.length >= 1000} aria-label={`Delete habit ${habit.title}`} className="rounded px-2 py-1 text-[11px] text-muted-foreground hover:text-destructive disabled:opacity-50"><Trash2 size={14} /></button></div>{habit.description && <p className="mt-1 text-xs text-muted-foreground">{habit.description}</p>}<div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground"><span>{habit.frequency === 'weekly' ? 'Weekly' : 'Daily'}</span><span>Next: {dateLabel(habit.current?.due_date)}</span><span>{habit.completedCount} check-ins in loaded history</span></div><div className="mt-3 inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs"><Flame size={13} className={habit.currentStreak ? 'text-orange-500' : 'text-muted-foreground'} /><span>{habit.currentStreak} {habit.frequency === 'weekly' ? 'week' : 'day'} streak</span></div>{needsScheduleRetry && <p className="mt-2 text-[11px] text-primary">Next check-in needs scheduling. Press the check button to retry.</p>}{checkedToday && <p className="mt-2 text-[11px] text-primary">Checked in today.</p>}{habit.current?.due_date > today && <p className="mt-2 text-[11px] text-muted-foreground">This check-in opens on {dateLabel(habit.current.due_date)}.</p>}
                <details className="mt-3 border-t border-border pt-3"><summary className="cursor-pointer text-xs font-medium">Saved check-in history</summary><ul className="mt-2 space-y-2">{[...habit.occurrences].reverse().map(occurrence=><li key={occurrence.id} className="flex flex-wrap justify-between gap-2 text-xs"><time dateTime={occurrence.due_date||undefined}>{dateLabel(occurrence.due_date)}</time><span>{({completed:'Completed',overdue:'Overdue · no completion recorded',due:'Due today',scheduled:'Scheduled',future_recorded:'Future-dated completion · excluded from statistics',invalid:'Invalid scheduled date'})[habitOccurrenceState(occurrence,today)]}</span></li>)}</ul></details></div></div></li>;
            })}</ul>
              : <div className="rounded-lg border border-dashed border-border px-5 py-10 text-center"><Flame size={24} aria-hidden="true" className="mx-auto text-muted-foreground" /><p className="mt-2 text-sm font-medium">No habits tracked</p><p className="mt-1 text-xs text-muted-foreground">Add a routine to begin building a check-in history.</p></div>}
        </section>

        {loadedOwner === user?.id && <section className="rounded-xl border border-border bg-card p-4 sm:p-5" aria-label="New habit form"><form onSubmit={createHabit}><div className="mb-4 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Add a routine</h2><button type="submit" disabled={saving || loading || needsReload || !title.trim()} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50"><Save size={14} />{saving ? 'Saving…' : 'Save habit'}</button></div>
          <label htmlFor="habit-title" className="mb-1.5 block text-xs font-medium text-muted-foreground">Habit</label><input id="habit-title" disabled={saving || loading || needsReload} required maxLength={160} value={title} onChange={event => setTitle(event.target.value)} placeholder="Read for 20 minutes" className="mb-4 min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm" />
          <label htmlFor="habit-description" className="mb-1.5 block text-xs font-medium text-muted-foreground">Details</label><textarea id="habit-description" disabled={saving || loading || needsReload} rows={3} maxLength={5000} value={description} onChange={event => setDescription(event.target.value)} placeholder="Optional notes about your routine" className="mb-4 w-full resize-y rounded-lg border border-border bg-background p-3 text-sm" />
          <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium text-muted-foreground">Frequency<select value={frequency} disabled={saving || loading || needsReload} onChange={event => setFrequency(event.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"><option value="daily">Daily</option><option value="weekly">Weekly</option></select></label><label className="text-xs font-medium text-muted-foreground">First check-in date<input required type="date" value={startDate} disabled={saving || loading || needsReload} onChange={event => setStartDate(event.target.value)} className="mt-1.5 min-h-10 w-full rounded-lg border border-border bg-background px-3 text-sm" /></label></div>
          <p className="mt-4 text-[11px] text-muted-foreground">Check-ins are stored as completed Life tasks. Completing one schedules the next day or week, and the app prevents duplicate occurrences.</p>
        </form></section>}
      </div>
    </div>
  );
}
