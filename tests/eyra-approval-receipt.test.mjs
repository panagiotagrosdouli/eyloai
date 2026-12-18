import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validEyraApprovalInput, validEyraApprovalReceipt } from '../src/lib/eyra-approval-receipt.mjs';

const owner = '30000000-0000-4000-8000-000000000001';
const run = '30000000-0000-4000-8000-000000000002';
const record = '30000000-0000-4000-8000-000000000003';
const input = {request:'Create a project',approvalToken:'payload.signature',expectedUserId:owner,expectedTool:'project.create'};
const receipt = {status:'completed',run_id:run,action:{tool:'project.create',status:'succeeded',record_id:record}};

test('approval input requires a specific owner, supported tool and bounded token', () => {
  assert.equal(validEyraApprovalInput(input),true);
  for (const change of [{expectedUserId:null},{expectedUserId:'invalid'},{expectedTool:'unknown'},{request:' '},{request:'x'.repeat(2001)},{approvalToken:'invalid'},{approvalToken:'x'.repeat(16000)+'.sig'}]) {
    assert.equal(validEyraApprovalInput({...input,...change}),false);
  }
});
test('completed approval requires valid execution and destination IDs and the reviewed tool', () => {
  assert.equal(validEyraApprovalReceipt(receipt,'project.create'),true);
  assert.equal(validEyraApprovalReceipt(receipt,'library.save_paper'),false);
  for (const change of [{status:'needs_review'},{run_id:'invalid'},{action:null},{action:{...receipt.action,status:'failed'}},{action:{...receipt.action,record_id:null}},{action:{...receipt.action,record_id:'invalid'}}]) {
    assert.equal(validEyraApprovalReceipt({...receipt,...change},'project.create'),false);
  }
});
test('preview and exact approval pass initiating owner and review tool through transport', () => {
  const ui = readFileSync(new URL('../src/components/eyra/EyraCommandCenter.jsx',import.meta.url),'utf8');
  const client = readFileSync(new URL('../src/lib/eyra-intelligence.js',import.meta.url),'utf8');
  assert.match(ui,/preview_write_actions: true,\s*expected_user_id: owner/);
  assert.match(ui,/expectedUserId: owner, expectedTool: preview\.proposals\[0\]\?\.tool/);
  assert.match(client,/cache: 'no-store', redirect: 'error',\s*\}, expectedUserId\)/);
  assert.match(client,/validEyraApprovalReceipt\(result, expectedTool\)/);
});
