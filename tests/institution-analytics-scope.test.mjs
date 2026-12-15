import test from 'node:test';
import assert from 'node:assert/strict';
import { validWorkspaceAnalyticsPayload, projectWorkspaceAnalytics, describeAnalyticsScope } from '../src/lib/analytics-readiness.mjs';
const valid = {scope:'personal',institution_id:'fixture',institution_name:'Workspace',members:1,ai_actions_this_month:0,generated_at:'2026-12-14T09:00:00Z',counts:{projects:0,saved_papers:3,saved_researchers:0,saved_opportunities:0,meetings:0,watchlists:0}};
test('analytics rejects invalid scope, dates, counts and personal member totals',()=>{
  for(const value of [{...valid,scope:'global'},{...valid,members:2},{...valid,generated_at:'invalid'},{...valid,institution_id:''},{...valid,ai_actions_this_month:Number.MAX_SAFE_INTEGER+1},{...valid,counts:{...valid.counts,projects:-1}},{...valid,counts:{...valid.counts,projects:'0'}}]) {
    assert.equal(validWorkspaceAnalyticsPayload(value),false);
    assert.throws(()=>projectWorkspaceAnalytics(value),/invalid response/);
  }
  assert.equal(validWorkspaceAnalyticsPayload(valid),true);
  assert.equal(validWorkspaceAnalyticsPayload({...valid,scope:'institution',members:4}),true);
});
test('projection strips unexpected fields including private detail and extra metrics',()=>{
  assert.deepEqual(projectWorkspaceAnalytics({...valid,private_notes:['fixture'],counts:{...valid.counts,private_metric:42}}),valid);
});
test('scope descriptions distinguish personal records from institution-owned inventory',()=>{
  assert.match(describeAnalyticsScope('institution'),/personal workspaces of active members/);
  assert.match(describeAnalyticsScope('institution'),/Not an organization-owned project inventory/);
  assert.match(describeAnalyticsScope('personal'),/personal workspace only/);
});
