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

test('receipt comparison rejects lossy non-JSON values on either side',()=>{
 for(const [bad,other] of [[NaN,null],[Infinity,null],[undefined,null],[{x:undefined},{}],[Array(1),[null]],[new Date(0),{}],[1n,1],[()=>{},null]]){
  for(const [left,right] of [[bad,other],[other,bad]]) assert.throws(()=>verifyAgentWriteReceipt({...receipt,data:left},'owner',{data:right}),/could not be verified/);
 }
});
test('receipt comparison rejects cycles and symbol keys without silently dropping data',()=>{
 const x={};x.x=x;
 assert.throws(()=>verifyAgentWriteReceipt({...receipt,data:x},'owner',{data:x}),/could not be verified/);
 assert.throws(()=>verifyAgentWriteReceipt({...receipt,data:{}},'owner',{data:{[Symbol('x')]:true}}),/could not be verified/);
});
test('valid JSON preserves array order and ignores only object property order',()=>{
 const x={a:1};
 assert.ok(verifyAgentWriteReceipt({...receipt,data:[x,x]},'owner',{data:[{a:1},{a:1}]}));
 assert.ok(verifyAgentWriteReceipt({...receipt,data:{a:1,b:[null,2]}},'owner',{data:{b:[null,2],a:1}}));
 assert.throws(()=>verifyAgentWriteReceipt({...receipt,data:[2,1]},'owner',{data:[1,2]}),/could not be verified/);
});
