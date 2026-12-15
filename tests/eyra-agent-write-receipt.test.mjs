import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyAgentWriteReceipt } from '../src/lib/eyra-agent-write-receipt.mjs';
const payload={title:'Review evidence',project_id:null,tags:['eyra'],content:'Reviewed draft'};
const receipt={...payload,id:'note-1',user_id:'owner',updated_date:'2026-12-13T10:00:00Z'};
test('reviewed agent actions require owner, version and exact submitted fields',()=>{
 assert.deepEqual(verifyAgentWriteReceipt(receipt,'owner',payload),receipt);
 for(const bad of [{...receipt,user_id:'other'},{...receipt,content:'changed'},{...receipt,tags:[]},{...receipt,project_id:'other-project'},{...receipt,updated_date:null},{...receipt,id:''}]) assert.throws(()=>verifyAgentWriteReceipt(bad,'owner',payload),/could not be verified/);
 assert.throws(()=>verifyAgentWriteReceipt({id:'note-1'},'owner',payload),/could not be verified/);
});
test('calendar receipt accepts equivalent instants, not changed dates',()=>{
 const intended={start_at:'2026-12-13T00:00:00.000Z',end_at:'2026-12-14T00:00:00.000Z',reminder_at:null};
 const saved={...receipt,...intended,start_at:'2026-12-13T00:00:00+00:00'};
 assert.deepEqual(verifyAgentWriteReceipt(saved,'owner',intended),saved);
 assert.throws(()=>verifyAgentWriteReceipt({...saved,end_at:'2026-12-15T00:00:00Z'},'owner',intended),/could not be verified/);
});
test('workflow receipt binds the project and canonical complete workbench',()=>{
 const intended={product_workbench:{workflows:{records:[],version:1}}};
 const saved={...receipt,id:'project-1',product_workbench:{workflows:{version:1,records:[]}}};
 assert.deepEqual(verifyAgentWriteReceipt(saved,'owner',intended,'project-1'),saved);
 assert.throws(()=>verifyAgentWriteReceipt(saved,'owner',intended,'project-2'),/could not be verified/);
 assert.throws(()=>verifyAgentWriteReceipt({...saved,product_workbench:{}},'owner',intended,'project-1'),/could not be verified/);
});
