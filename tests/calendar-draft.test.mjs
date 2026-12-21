import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { changeCalendarMode, calendarDraftPayload, eventsForMonth } from '../src/lib/calendar-domain.mjs';

test('all-day mode covers each occupied day and retains exclusive midnight boundaries', () => {
  const draft = { title: 'Review', all_day: false, start_at: '2028-02-29T10:00', end_at: '2028-02-29T11:00' };
  const day = changeCalendarMode(draft, true);
  assert.equal(day.start_at, '2028-02-29');
  assert.equal(calendarDraftPayload(day).end_at, '2028-03-01T00:00:00.000Z');
  assert.equal(changeCalendarMode(day, false).end_at, '2028-03-01T00:00');
  assert.equal(changeCalendarMode({ ...draft, end_at: '2028-03-01T00:00' }, true).end_at, '2028-03-01');
  assert.equal(changeCalendarMode({ ...draft, end_at: '2028-03-01T00:01' }, true).end_at, '2028-03-02');
  assert.equal(changeCalendarMode({ ...day, end_at: '' }, false).end_at, '');
});

test('title edits preserve the second fall-back hour and skipped spring times are rejected', () => {
  const source = `
    import assert from 'node:assert/strict';
    import { calendarDraftPayload } from './src/lib/calendar-domain.mjs';
    const selected = { start_at: '2026-11-01T09:30:45.123Z', end_at: '2026-11-01T10:30:05.001Z', reminder_at: '2026-11-01T09:15:00.000Z' };
    const draft = { title: 'Edited', start_at: '2026-11-01T01:30', end_at: '2026-11-01T02:30', reminder_at: '2026-11-01T01:15' };
    const saved = calendarDraftPayload(draft, selected);
    for (const field of Object.keys(selected)) assert.equal(saved[field], selected[field]);
    for (const field of Object.keys(selected)) {
      assert.throws(() => calendarDraftPayload({ ...draft, [field]: '2026-03-08T02:30' }, selected), /skipped/);
    }
  `;
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', source], {
    env: { ...process.env, TZ: 'America/Los_Angeles' }, encoding: 'utf8',
  });
  assert.equal(child.status, 0, child.stderr);
});

test('month sorts by instant when events use different offsets', () => {
  const later = { start_at: '2026-11-12T10:00:00Z' };
  const earlier = { start_at: '2026-11-12T11:00:00+02:00' };
  assert.deepEqual(eventsForMonth([later, earlier], 2026, 10), [earlier, later]);
});
