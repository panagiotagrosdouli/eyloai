import test from 'node:test';
import assert from 'node:assert/strict';
import { requireCollaborationInsert, requireCollaborationUpdate, requireTeamRoleReceipt, requireTeamRemovalReceipt } from '../src/lib/collaboration-receipts.mjs';

const member = {id:'membership-a',team_id:'team-a',user_id:'member-a',role:'member'};
test('team role changes require the exact membership, team, user and requested role',()=>{
  const result={...member,role:'admin'};
  assert.equal(requireTeamRoleReceipt(result,member,'admin'),result);
  for(const receipt of [null,member,{...result,id:'other'},{...result,team_id:'other'},{...result,user_id:'other'}])
    assert.throws(()=>requireTeamRoleReceipt(receipt,member,'admin'),/could not be verified/);
  assert.throws(()=>requireTeamRoleReceipt({...member,role:'owner'},member,'owner'));
});
test('removal must confirm the specific team and member, not only a boolean',()=>{
  const result={removed:true,team_id:member.team_id,user_id:member.user_id};
  assert.equal(requireTeamRemovalReceipt(result,member),result);
  for(const receipt of [{removed:true},{...result,removed:false},{...result,user_id:'other'},{...result,team_id:'other'}])
    assert.throws(()=>requireTeamRemovalReceipt(receipt,member),/could not be verified/);
});
test('insert confirmation includes the original payload and owner',()=>{
  const payload={team_id:'team-a',recipient_id:'member-b'};
  const row={...payload,id:'invite-a',user_id:'owner-a'};
  assert.equal(requireCollaborationInsert([row],'owner-a',payload),row);
  for(const rows of [[],[row,row],[{...row,recipient_id:'other'}],[{...row,user_id:'other'}],[{...row,id:' '}],null])
    assert.throws(()=>requireCollaborationInsert(rows,'owner-a',payload));
});
test('updates reject stale or unrelated receipts even when the record ID matches',()=>{
  const original={id:'invite-a',user_id:'owner-a',recipient_id:'member-a',team_id:'team-a',status:'pending'};
  const changed={...original,status:'declined',updated_date:'2026-12-14T09:00:00Z'};
  assert.equal(requireCollaborationUpdate(changed,original,{status:'declined'}),changed);
  for(const receipt of [null,{...changed,status:'pending'},{...changed,user_id:'other'},{...changed,team_id:'other'},{...changed,recipient_id:'other'},{...changed,updated_date:'invalid'}])
    assert.throws(()=>requireCollaborationUpdate(receipt,original,{status:'declined'}));
});
