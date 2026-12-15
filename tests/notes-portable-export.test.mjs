import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPortableNotes } from '../src/lib/notes-portable-export.mjs';
const owner='owner-a', stamp=new Date('2026-12-15T12:00:00Z');
const note=(id,patch={})=>({id,user_id:owner,title:'Research notes',content:'  exact saved text\n',tags:['science'],version:2,updated_date:'2026-12-14T10:00:00Z',...patch});
test('portable note snapshots preserve selected saved text and omit account, project and history fields',()=>{
 const result=buildPortableNotes([note('a',{project_id:'private-project',history:['private-history']})],owner,stamp);
 assert.deepEqual(result.notes,[{title:'Research notes',content:'  exact saved text\n',tags:['science'],version:2,updatedAt:'2026-12-14T10:00:00.000Z'}]);
 assert.equal(result.count,1);
 for(const value of ['owner-a','private-project','private-history','user_id'])assert.ok(!JSON.stringify(result).includes(value));
});
test('ambiguous, foreign, malformed or oversized snapshots fail closed',()=>{
 for(const rows of [[],[note('a'),note('a')],[note('a',{user_id:'foreign'})],[note('a',{version:0})],[note('a',{content:null})],[note('a',{tags:[1]})],[note('a',{updated_date:'invalid'})],Array.from({length:11},(_,i)=>note(String(i),{content:'x'.repeat(100000)}))])assert.throws(()=>buildPortableNotes(rows,owner,stamp));
 assert.throws(()=>buildPortableNotes([note('a')],null,stamp));
});
test('export copies tags without mutating saved records',()=>{
 const row=note('a');
 const result=buildPortableNotes([row],owner,stamp);
 result.notes[0].tags.push('new');
 assert.deepEqual(row.tags,['science']);
});
