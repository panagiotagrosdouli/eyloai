import test from 'node:test';
import assert from 'node:assert/strict';
import { eventsForMonth, nextEventStart, nextCalendarOccurrence, normalizeCalendarEvent, eventOccursOnDay, calendarEventLabel, loadExactCalendarEvent, calendarEventViewDate, CALENDAR_TARGET_ERROR } from '../src/lib/calendar-domain.mjs';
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


test('calendar ignores superseded loads and discloses capped event coverage', async () => {
  const page = await readFile(new URL('../src/pages/Calendar.jsx', import.meta.url), 'utf8');
  assert.match(page, /const epoch = \+\+loadEpoch\.current/);
  assert.match(page, /ownerId !== owner\.current \|\| epoch !== loadEpoch\.current/);
  assert.match(page, /events\.length >= 1000/);
  assert.match(page, /Calendar coverage may be incomplete/);
});


test('calendar isolates private state by account and protects pending writes', async () => {
  const page = await readFile(new URL('../src/pages/Calendar.jsx', import.meta.url), 'utf8');
  assert.ok(page.includes('<OwnedCalendar key={user.id} user={user} />'));
  assert.ok(page.includes('owner.current = null; loadEpoch.current += 1; operationRef.current = null;'));
  assert.ok(page.includes('<fieldset disabled={saving || loading || loadingTarget}'));
  assert.ok(page.includes('operationRef.current || loading || dirty || !selected'));
  assert.ok(page.includes('receipt?.id !== selected.id'));
  assert.ok(page.includes('selected && saved.id !== selected.id'));
  assert.ok(page.includes('next.id === selected.id'));
});

test('calendar focus resolves older events using the initiating account and exact ID', async () => {
  const id = '12345678-1234-4234-8234-123456789abc';
  const record = event({ id, user_id: 'owner-a', updated_date: '2026-12-01T10:00:00Z' });
  const calls = [];
  assert.deepEqual(await loadExactCalendarEvent({ repository: { get: async (...args) => { calls.push(args); return record; } }, id, ownerId: 'owner-a' }), record);
  assert.deepEqual(calls, [[id, 'owner-a']]);
  for (const bad of [null, { ...record, id: 'wrong' }, { ...record, user_id: 'owner-b' }, { ...record, updated_date: 'invalid' }, { ...record, end_at: record.start_at }]) {
    await assert.rejects(loadExactCalendarEvent({ repository: { get: async () => bad }, id, ownerId: 'owner-a' }), { message: CALENDAR_TARGET_ERROR });
  }
  await assert.rejects(loadExactCalendarEvent({ repository: { get: async () => assert.fail('invalid ID must not query') }, id: '../event', ownerId: 'owner-a' }), { message: CALENDAR_TARGET_ERROR });
});

test('calendar exact event opens the correct floating or local month', async () => {
  const { spawnSync } = await import('node:child_process');
  const moduleUrl = new URL('../src/lib/calendar-domain.mjs', import.meta.url).href;
  for (const zone of ['America/Los_Angeles', 'Europe/Athens', 'Pacific/Kiritimati']) {
    const source = "import assert from 'node:assert/strict'; import {calendarEventViewDate} from " + JSON.stringify(moduleUrl)
      + "; const e={start_at:'2026-11-01T00:00:00Z'}; assert.equal(calendarEventViewDate({...e,all_day:true}).getMonth(),10); assert.equal(calendarEventViewDate(e).getMonth()," + (zone === 'America/Los_Angeles' ? 9 : 10) + ");";
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', source], { env: { ...process.env, TZ: zone }, encoding: 'utf8' });
    assert.equal(child.status, 0, child.stderr);
  }
  assert.throws(() => calendarEventViewDate({ start_at: 'invalid' }), /invalid/);
});

test('manual recurrence preserves local start time through DST and keeps all-day dates floating', async () => {
  const { spawnSync } = await import('node:child_process');
  const moduleUrl = new URL('../src/lib/calendar-domain.mjs', import.meta.url).href;
  const cases = [
    { zone: 'Europe/Athens', start: '2026-03-28T07:00:00Z', expected: '2026-03-29T06:00:00.000Z', skipped: '2026-03-28T01:30:00Z', fallStart: '2026-10-24T06:00:00Z', fallExpected: '2026-10-25T07:00:00.000Z' },
    { zone: 'America/Los_Angeles', start: '2026-03-07T17:00:00Z', expected: '2026-03-08T16:00:00.000Z', skipped: '2026-03-07T10:30:00Z', fallStart: '2026-10-31T16:00:00Z', fallExpected: '2026-11-01T17:00:00.000Z' },
  ];
  for (const details of cases) {
    const source = `import assert from 'node:assert/strict'; import {nextCalendarOccurrence} from ${JSON.stringify(moduleUrl)};
      const c=${JSON.stringify(details)};
      const event=start=>({title:'Meeting',start_at:start,end_at:new Date(Date.parse(start)+3600000).toISOString(),recurrence:'daily',reminder_at:start});
      const next=nextCalendarOccurrence(event(c.start));
      assert.equal(next.start_at,c.expected);
      assert.equal(Date.parse(next.end_at)-Date.parse(next.start_at),3600000);
      assert.equal(next.reminder_at,null);
      assert.equal(nextCalendarOccurrence(event(c.fallStart)).start_at,c.fallExpected);
      assert.throws(()=>nextCalendarOccurrence(event(c.skipped)),/skipped local time/);
      const floating=nextCalendarOccurrence({title:'Deadline',all_day:true,start_at:'2026-03-28T00:00:00Z',end_at:'2026-03-30T00:00:00Z',recurrence:'daily'});
      assert.equal(floating.start_at,'2026-03-29T00:00:00.000Z');
      assert.equal(floating.end_at,'2026-03-31T00:00:00.000Z');`;
    const child=spawnSync(process.execPath,['--input-type=module','-e',source],{env:{...process.env,TZ:details.zone},encoding:'utf8'});
    assert.equal(child.status,0,child.stderr);
  }
});

test('manual recurrence clamps monthly dates and refuses unsupported recurrence', () => {
  const next=nextCalendarOccurrence(event({all_day:true,start_at:'2026-01-31T00:00:00Z',end_at:'2026-02-02T00:00:00Z',recurrence:'monthly'}));
  assert.equal(next.start_at,'2026-02-28T00:00:00.000Z');
  assert.equal(next.end_at,'2026-03-02T00:00:00.000Z');
  assert.throws(()=>nextCalendarOccurrence(event()),/frequency/);
});
