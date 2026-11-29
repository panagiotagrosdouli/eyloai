import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { eventsForMonth, nextCalendarEventRange, nextEventStart, normalizeCalendarEvent, eventOccursOnDay, calendarEventLabel, upcomingCalendarEvents } from '../src/lib/calendar-domain.mjs';
import { readFile } from 'node:fs/promises';

const event = (patch = {}) => ({ title: 'Exam review', start_at: '2026-11-12T10:00:00Z', end_at: '2026-11-12T11:00:00Z', recurrence: 'none', ...patch });

test('calendar event normalization bounds fields and stores UTC instants', () => {
  assert.deepEqual(normalizeCalendarEvent(event({ start_at: '2026-11-12T12:00+02:00', end_at: '2026-11-12T13:30+02:00' })).start_at, '2026-11-12T10:00:00.000Z');
  assert.throws(() => normalizeCalendarEvent(event({ title: '  ' })), /title is required/i);
  assert.throws(() => normalizeCalendarEvent(event({ description: 'x'.repeat(4001) })), /4000 characters/i);
});

test('calendar events require valid timezone datetimes and positive duration', () => {
  assert.throws(() => normalizeCalendarEvent(event({ start_at: '2026-11-12T10:00' })), /timezone/i);
  assert.throws(() => normalizeCalendarEvent(event({ end_at: '2026-11-12T10:00:00Z' })), /after the start/i);
  assert.throws(() => normalizeCalendarEvent(event({ reminder_at: '2026-11-12T11:00:00Z' })), /before the event ends/i);
});

test('calendar event recurrence and project links accept only supported values', () => {
  assert.equal(normalizeCalendarEvent(event({ recurrence: 'weekly' })).recurrence, 'weekly');
  assert.throws(() => normalizeCalendarEvent(event({ project_id: 'not-a-uuid' })), /Project ID is invalid/i);
});

test('monthly recurring event dates clamp at month end', () => {
  assert.equal(nextEventStart('2026-01-31T10:00:00.000Z', 'monthly'), '2026-02-28T10:00:00.000Z');
  assert.equal(nextEventStart('2026-11-12T10:00:00.000Z', 'weekly'), '2026-11-19T10:00:00.000Z');
  assert.throws(() => nextEventStart('2026-11-12T10:00:00Z', 'none'), /frequency/i);
});

test('calendar recurrence preserves local wall time across DST and floating all-day dates', () => {
  const moduleUrl = new URL('../src/lib/calendar-domain.mjs', import.meta.url).href;
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { nextCalendarEventRange } from ${JSON.stringify(moduleUrl)};
    const timed = nextCalendarEventRange({
      all_day: false,
      start_at: '2026-03-07T14:00:00.000Z',
      end_at: '2026-03-07T15:00:00.000Z',
    }, 'daily');
    assert.deepEqual(timed, { start_at: '2026-03-08T13:00:00.000Z', end_at: '2026-03-08T14:00:00.000Z' });
    const allDay = nextCalendarEventRange({
      all_day: true,
      start_at: '2026-03-07T00:00:00.000Z',
      end_at: '2026-03-09T00:00:00.000Z',
    }, 'daily');
    assert.deepEqual(allDay, { start_at: '2026-03-08T00:00:00.000Z', end_at: '2026-03-10T00:00:00.000Z' });
  `], { env: { ...process.env, TZ: 'America/New_York' }, encoding: 'utf8' });
});

test('dashboard includes current all-day and ongoing events without shifting their floating date', () => {
  const moduleUrl = new URL('../src/lib/calendar-domain.mjs', import.meta.url).href;
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict';
    import { upcomingCalendarEvents, calendarEventLabel } from ${JSON.stringify(moduleUrl)};
    const now = new Date('2026-11-12T15:00:00-08:00');
    const events = [
      { id: 'allday-today', all_day: true, start_at: '2026-11-12T00:00:00.000Z', end_at: '2026-11-13T00:00:00.000Z' },
      { id: 'future-all-day', all_day: true, start_at: '2026-11-13T00:00:00.000Z', end_at: '2026-11-14T00:00:00.000Z' },
      { id: 'ongoing', all_day: false, start_at: '2026-11-12T22:00:00.000Z', end_at: '2026-11-13T02:00:00.000Z' },
      { id: 'finished', all_day: false, start_at: '2026-11-12T19:00:00.000Z', end_at: '2026-11-12T20:00:00.000Z' },
    ];
    assert.deepEqual(upcomingCalendarEvents(events, now).map(item => item.id), ['allday-today', 'ongoing', 'future-all-day']);
    assert.match(calendarEventLabel(events[0], 'en-US'), /Nov 12, 2026 · All day/);
  `], { env: { ...process.env, TZ: 'America/Los_Angeles' }, encoding: 'utf8' });
});

test('calendar month selector returns only events in month ordered by start', () => {
  const items = [event({ id: 'b', start_at: '2026-11-20T10:00:00Z' }), event({ id: 'a', start_at: '2026-11-01T10:00:00Z' }), event({ id: 'c', start_at: '2026-12-01T10:00:00Z' })];
  assert.deepEqual(eventsForMonth(items, 2026, 10).map(item => item.id), ['a', 'b']);
});

test('calendar persists events through owner-scoped RLS and validates project ownership', async () => {
  const migration = await readFile(new URL('../supabase/migrations/20261112173500_eylo_calendar_events.sql', import.meta.url), 'utf8');
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /auth\.uid\(\).*user_id/s);
  assert.match(migration, /Event project must belong to its owner/i);
  assert.match(migration, /grant select, insert, update, delete on public\.calendar_events to authenticated/i);
});

test('calendar route is protected within the authenticated layout and repository is mapped', async () => {
  const [app, repository, ui] = await Promise.all([
    readFile(new URL('../src/App.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/services/supabase-entities.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/Calendar.jsx', import.meta.url), 'utf8'),
  ]);
  assert.match(app, /<Route element=\{<ProtectedRoute \/>\}>[\s\S]*<Route path="\/calendar" element=\{<Calendar \/>\}/);
  assert.match(repository, /CalendarEvent: \{ table: 'calendar_events' \}/);
  assert.match(ui, /updateIfUnchanged/);
  assert.match(ui, /no external calendar sync is not connected|external calendar sync is not connected/i);
  assert.match(ui, /Add next occurrence/);
});


test('all-day events preserve midnight boundaries and use an exclusive end date', () => {
  const value=normalizeCalendarEvent(event({all_day:true,start_at:'2026-11-01T00:00:00Z',end_at:'2026-11-03T00:00:00Z'}));
  assert.equal(value.all_day,true);
  assert.equal(eventOccursOnDay(value,2026,10,1),true);
  assert.equal(eventOccursOnDay(value,2026,10,2),true);
  assert.equal(eventOccursOnDay(value,2026,10,3),false);
  assert.match(calendarEventLabel(value,'en-US'),/Nov 1, 2026 – Nov 2, 2026 · All day/);
  assert.throws(()=>normalizeCalendarEvent(event({all_day:true})),/midnight boundaries/);
});

test('month/day selection separates viewer-local timed events from floating all-day dates', async () => {
  const {spawnSync}=await import('node:child_process');
  const moduleUrl = new URL('../src/lib/calendar-domain.mjs',import.meta.url).href;
  for(const zone of ['America/Los_Angeles','Pacific/Kiritimati','Europe/Athens']) {
    const code = `import assert from 'node:assert/strict';import {eventsForMonth,eventOccursOnDay,calendarEventLabel} from ${JSON.stringify(moduleUrl)};
      const allDay={all_day:true,start_at:'2026-11-01T00:00:00Z',end_at:'2026-11-02T00:00:00Z'};
      assert.equal(eventsForMonth([allDay],2026,9).length,0);
      assert.equal(eventsForMonth([allDay],2026,10).length,1);
      assert.equal(eventOccursOnDay(allDay,2026,10,1),true);
      assert.equal(calendarEventLabel(allDay,'en-US'),'Nov 1, 2026 · All day');
      const timed={start_at:'2026-11-01T00:00:00Z',end_at:'2026-11-01T01:00:00Z'};
      assert.equal(eventOccursOnDay(timed,2026,9,31),${JSON.stringify(zone==='America/Los_Angeles')});`;
    const child=spawnSync(process.execPath,['--input-type=module','-e',code],{env:{...process.env,TZ:zone},encoding:'utf8'});
    assert.equal(child.status,0,child.stderr);
  }
});


test('Calendar rejects impossible dates instead of silently moving deadlines to another month', () => {
  for (const date of ['2026-02-29','2026-02-30','2026-04-31']) {
    assert.throws(()=>normalizeCalendarEvent(event({all_day:true,start_at:date+'T00:00:00Z',end_at:'2026-05-02T00:00:00Z'})),/real calendar date/);
  }
  assert.equal(normalizeCalendarEvent(event({all_day:true,start_at:'2028-02-29T00:00:00Z',end_at:'2028-03-01T00:00:00Z'})).start_at,'2028-02-29T00:00:00.000Z');
});
