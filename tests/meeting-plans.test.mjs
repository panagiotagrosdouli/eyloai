import test from 'node:test';
import assert from 'node:assert/strict';
import moment from 'moment';

import { upcomingMeetingPlans, parseMeetingDate } from '../src/lib/meeting-plans.mjs';

test('upcoming meeting plans exclude invalid and past dates and sort the next three chronologically', () => {
  const meetings = [
    { id: 'later', date: '2026-11-12' },
    { id: 'tomorrow', date: '2026-11-10' },
    { id: 'today', date: '2026-11-09' },
    { id: 'past', date: '2026-11-08' },
    { id: 'invalid', date: 'not-a-date' },
    { id: 'farthest', date: '2026-11-15' },
  ];

  assert.deepEqual(
    upcomingMeetingPlans(meetings, moment('2026-11-09T12:00:00')).map(meeting => meeting.id),
    ['today', 'tomorrow', 'later'],
  );
});

test('upcoming meeting plans tolerate missing collections', () => {
  assert.deepEqual(upcomingMeetingPlans(null, moment('2026-11-09')), []);
});

test('upcoming meeting plans accept calendar-valid ISO dates and reject ambiguous or invalid inputs', () => {
  const meetings = [
    { id: 'iso-date', date: '2026-11-10' },
    { id: 'iso-timestamp', date: '2026-11-10T09:00:00Z' },
    { id: 'impossible-date', date: '2026-02-30' },
    { id: 'localized-date', date: 'Nov 10 2026' },
    { id: 'number-date', date: 1794268800000 },
    { id: 'blank-date', date: '   ' },
  ];

  assert.deepEqual(
    upcomingMeetingPlans(meetings, moment('2026-11-09')).map(meeting => meeting.id),
    ['iso-date', 'iso-timestamp'],
  );
});

test('upcoming meeting plans order offset ISO timestamps by their actual instant', () => {
  const meetings = [
    { id: 'later-instant', date: '2026-11-10T10:00:00+02:00' },
    { id: 'earlier-instant', date: '2026-11-10T07:30:00Z' },
  ];

  assert.deepEqual(
    upcomingMeetingPlans(meetings, moment('2026-11-09')).map(meeting => meeting.id),
    ['earlier-instant', 'later-instant'],
  );
});

test('shared strict meeting parser rejects localized, numeric and impossible values', () => {
  for (const value of ['Feb 30 2026', '2026-02-30', 1794268800000, null, '']) assert.equal(parseMeetingDate(value), null);
  assert.ok(parseMeetingDate('2026-12-15'));
  assert.ok(parseMeetingDate('2026-12-15T10:00:00+02:00'));
});
