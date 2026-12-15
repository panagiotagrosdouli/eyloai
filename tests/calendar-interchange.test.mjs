import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCalendarInterchange } from '../src/lib/calendar-interchange.mjs';
const owner='owner-a', id='00000000-0000-4000-8000-000000000001', stamp=new Date('2026-12-15T10:00:00Z');
const event=(patch={})=>({id,user_id:owner,title:'Research meeting',start_at:'2026-12-15T12:00:00+02:00',end_at:'2026-12-15T13:00:00+02:00',...patch});
const build=rows=>buildCalendarInterchange(rows,owner,stamp);
test('timed exports normalize UTC, contain stable identity and omit private extras',()=>{
 const text=build([event({description:'secret-note',project_title:'private-project',reminder_at:'2026-12-15T09:00:00Z',recurrence:'daily'})]);
 assert.ok(text.includes('DTSTART:20261215T100000Z\r\n'));
 assert.ok(text.includes('DTEND:20261215T110000Z\r\n'));
 assert.ok(text.includes('DTSTAMP:20261215T100000Z\r\n'));
 assert.ok(text.includes('UID:'+id+'@calendar.eyloai.vercel.app\r\n'));
 assert.ok(text.endsWith('END:VCALENDAR\r\n'));
 for(const value of ['secret-note','private-project','VALARM','RRULE','owner-a'])assert.ok(!text.includes(value));
});
test('all-day dates remain floating and preserve the exclusive end',()=>{
 const text=build([event({all_day:true,start_at:'2026-12-15T00:00:00Z',end_at:'2026-12-17T00:00:00Z'})]);
 assert.ok(text.includes('DTSTART;VALUE=DATE:20261215\r\n'));
 assert.ok(text.includes('DTEND;VALUE=DATE:20261217\r\n'));
});
test('content escaping prevents injected properties and folds multibyte text',()=>{
 const title='Ελληνικά🙂'.repeat(10)+',;\\\r\nATTENDEE:example@example.org';
 const text=build([event({title})]);
 const unfolded=text.replace(/\r\n[ \t]/g,'');
 assert.ok(unfolded.includes('SUMMARY:'+'Ελληνικά🙂'.repeat(10)+'\\,\\;\\\\\\nATTENDEE:example@example.org'));
 assert.ok(!text.includes('\r\nATTENDEE:'));
 for(const line of text.split('\r\n'))assert.ok(Buffer.byteLength(line,'utf8')<=75);
});
test('invalid, foreign or duplicate saved events fail closed',()=>{
 for(const rows of [[],[event({user_id:'foreign'})],[event({id:'invalid'})],[event(),event()],[event({start_at:'2026-02-30T00:00:00Z'})],[event({all_day:true})],[event({start_at:'2026-12-15T10:00:00.100Z',end_at:'2026-12-15T10:00:00.500Z'})]])assert.throws(()=>build(rows));
});
