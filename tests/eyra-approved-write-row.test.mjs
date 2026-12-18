import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyApprovedWriteRow } from '../server/eyra-approved-write-row.mjs';

const owner = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const project = {title:'Research',description:'Reviewed',goal:'Audit',milestones:'',tasks:'',status:'planning'};
const row = {id,user_id:owner,data:project};

test('exact canonical owner, identity and all intended fields confirm a write',()=>{
  assert.equal(verifyApprovedWriteRow([row],owner,project),row);
});
test('foreign or missing canonical owner, invalid UUID and ambiguous rows are rejected',()=>{
  for(const rows of [[],[row,row],[{...row,user_id:undefined}],[{...row,user_id:id,data:{...project,user_id:owner}}],[{...row,id:'invalid'}],null,{}]) {
    assert.throws(()=>verifyApprovedWriteRow(rows,owner,project),/could not be verified/);
  }
});
test('matching title cannot conceal modified or missing approved fields',()=>{
  for(const key of Object.keys(project)) {
    const changed={...project,[key]:'modified'};
    assert.throws(()=>verifyApprovedWriteRow([{...row,data:changed}],owner,project));
    delete changed[key];
    assert.throws(()=>verifyApprovedWriteRow([{...row,data:changed}],owner,project));
  }
});
test('paper receipt requires the reviewed DOI and exact new metadata',()=>{
  const paper={title:'Paper',doi:'10.1234/test',year:2026,summary:''};
  const saved={...row,data:paper};
  assert.equal(verifyApprovedWriteRow([saved],owner,paper),saved);
  assert.throws(()=>verifyApprovedWriteRow([{...saved,data:{...paper,year:'2026'}}],owner,paper));
  assert.throws(()=>verifyApprovedWriteRow([{...saved,data:{...paper,doi:'10.1234/other'}}],owner,{doi:paper.doi}));
});
