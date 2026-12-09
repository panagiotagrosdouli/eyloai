import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = name => readFileSync(new URL('../src/pages/'+name+'.jsx',import.meta.url),'utf8');
test('calendar and notes mutations retain initiating owner and guard operation cleanup',()=>{
 const calendar=read('Calendar'),notes=read('Notes');
 assert.match(calendar,/CalendarEvent\.delete\(selected.id, userId\)/);
 assert.match(calendar,/CalendarEvent\.create\(data, userId\)/);
 assert.match(calendar,/operationRef.current === operation/);
 assert.match(notes,/Note\.versions\(noteId, 50, ownerId\)/);
 assert.match(notes,/epoch === selectionEpochRef.current/);
 assert.match(notes,/Note\.create\(savePayload, ownerId\)/);
 assert.match(notes,/Note\.delete\(selected.id, ownerId\)/);
 assert.match(notes,/savingRef.current === operation/);
});
test('time tracker checks initiating owner before mutations and serializes writes',()=>{
 const time=read('TimeTracker');
 assert.match(time,/session.user.id !== ownerId \|\| currentOwnerRef.current !== ownerId/);
 assert.match(time,/operationRef.current === operation/);
 assert.match(time,/disabled=\{active\|\|saving\}/);
});
test('completed time-entry details can be corrected through an owner-checked compare-and-set',()=>{
 const time=read('TimeTracker');
 assert.match(time,/updateTimeEntryDetails\(requireSupabase\(\), entry, session.user.id, editDraft\)/);
 assert.match(time,/current.user.id !== session.user.id \|\| currentOwnerRef.current !== ownerId/);
 assert.match(time,/entry.ended_at == null \|\| entry.user_id !== ownerId/);
 assert.match(time,/Edit time entry/);
});
