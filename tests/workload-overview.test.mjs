import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDayIndex, summarizeTaskWorkload, summarizeFlashcardWorkload } from '../src/lib/workload-overview.mjs';
test('date buckets use exact calendar dates across month and year boundaries',()=>{
 const today='2026-12-29';
 const row=(id,due_date,patch={})=>({id,status:'todo',due_date,...patch});
 const r=summarizeTaskWorkload([
 row('1','2026-12-28'),row('2',today,{kind:'exam'}),row('3','2027-01-05',{kind:'exam'}),row('4','2027-01-06'),row('5',null,{kind:'exam'}),row('6','2026-02-30'),row('7','2026-12-20',{status:'done'}),row('8','2026-12-20',{kind:'exam'}),
 ],today);
 assert.deepEqual(r,{overdue:2,today:1,nextSeven:1,later:1,undated:1,invalid:1,completed:1,upcomingExams:2});
 assert.equal(calendarDayIndex('2026-02-29'),null);
 assert.equal(calendarDayIndex('2028-02-29')+1,calendarDayIndex('2028-03-01'));
});
test('task summary does not silently count duplicate or unknown records',()=>{
 const row={id:'a',status:'todo',due_date:null};
 assert.throws(()=>summarizeTaskWorkload([row,row],'2026-12-15'));
 assert.throws(()=>summarizeTaskWorkload([{...row,status:'unknown'}],'2026-12-15'));
 assert.throws(()=>summarizeTaskWorkload([row],'2026-02-30'));
});
test('review forecast separates unscheduled, overdue and future cards',()=>{
 const cards=[null,'2026-12-14','2026-12-15','2026-12-22','2026-12-23','invalid'].map((due_date,i)=>({id:String(i),due_date}));
 assert.deepEqual(summarizeFlashcardWorkload([{id:'deck',cards}],'2026-12-15'),{unscheduled:1,overdue:1,today:1,nextSeven:1,later:1,invalid:1});
 assert.throws(()=>summarizeFlashcardWorkload([{id:'deck',cards:[{id:'a'},{id:'A'}]}],'2026-12-15'));
 assert.throws(()=>summarizeFlashcardWorkload([{id:'deck',cards:[]},{id:'deck',cards:[]}],'2026-12-15'));
});
