import test from 'node:test';
import assert from 'node:assert/strict';
import { createMeetingCalendarDraft } from '../src/lib/meeting-invitation.js';

const proposal = { id: 'proposal-1', title: 'Research discussion', date: '2026-11-03', time: '14:30', duration_minutes: 45 };
const create = fields => createMeetingCalendarDraft({ ...proposal, ...fields });
const field = (ics, name) => ics.split('\r\n').find(line => line.startsWith(name + ':'));

test('all newline variants in calendar text are escaped, never emitted as raw line breaks', () => {
  const ics = create({ title: 'One\rTwo\r\nThree\nFour', agenda: 'First\rSecond' });
  assert.equal(field(ics, 'SUMMARY'), 'SUMMARY:One\\nTwo\\nThree\\nFour');
  assert.equal(field(ics, 'DESCRIPTION'), 'DESCRIPTION:First\\nSecond\\nProposed meeting only. Confirmation required.');
  assert.doesNotMatch(ics.replace(/\r\n/g, ''), /[\r\n]/);
});

test('calendar description separates agenda from the tentative notice with an escaped newline', () => {
  assert.equal(field(create({ agenda: 'Path C:\\lab; notes, results' }), 'DESCRIPTION'),
    'DESCRIPTION:Path C:\\\\lab\\; notes\\, results\\nProposed meeting only. Confirmation required.');
  assert.equal(field(create({}), 'DESCRIPTION'), 'DESCRIPTION:Proposed meeting only. Confirmation required.');
});

test('forbidden control characters do not enter calendar text properties', () => {
  const ics = create({ title: 'A\u0000B\u000bC\u001fD\u007fE' });
  assert.equal(field(ics, 'SUMMARY'), 'SUMMARY:A B C D E');
  assert.doesNotMatch(ics, /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/);
});

test('calendar proposal retains tentative status, absolute timestamps and no attendee claim', () => {
  const ics = create({ meeting_link: 'https://meet.example.org/room' });
  assert.match(ics, /DTSTART:\d{8}T\d{6}Z\r\nDTEND:\d{8}T\d{6}Z/);
  assert.match(ics, /METHOD:PUBLISH/);
  assert.match(ics, /STATUS:TENTATIVE/);
  assert.match(ics, /LOCATION:https:\/\/meet.example.org\/room/);
  assert.doesNotMatch(ics, /ATTENDEE/);
  assert.throws(() => create({ date: '2026-02-30' }), /Invalid meeting date/);
  assert.throws(() => create({ meeting_link: 'javascript:alert(1)' }), /HTTPS/);
});
