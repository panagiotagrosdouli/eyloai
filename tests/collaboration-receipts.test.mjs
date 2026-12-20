import test from 'node:test';
import assert from 'node:assert/strict';
import { directoryProfilePatch, requireDirectoryReceipt, requireCollaborationInsert, requireCollaborationUpdate, requireTeamRoleReceipt, requireTeamRemovalReceipt } from '../src/lib/collaboration-receipts.mjs';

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

test('empty payloads and patches cannot prove a collaboration mutation',()=>{
 const original={id:'invite-a',user_id:'owner-a',recipient_id:'member-a',team_id:'team-a'};
 const changed={...original,updated_date:'2026-12-17T10:00:00Z'};
 for(const value of [null,{},[],Object.create({status:'accepted'})]){
  assert.throws(()=>requireCollaborationInsert([changed],'owner-a',value),/could not be verified/);
  assert.throws(()=>requireCollaborationUpdate(changed,original,value),/could not be verified/);
 }
 assert.throws(()=>requireCollaborationInsert([{...changed,id:' invite-a '}],'owner-a',{team_id:'team-a'}),/could not be verified/);
});
test('inherited or accessor-backed receipt identity and payload fields never confirm success',()=>{
 let touched=0;
 const row={id:'invite-a',user_id:'owner-a',team_id:'team-a',status:'accepted',updated_date:'2026-12-17T10:00:00Z'};
 const getter={...row};Object.defineProperty(getter,'status',{enumerable:true,get(){touched++;return 'accepted';}});
 const payload={};Object.defineProperty(payload,'status',{enumerable:true,get(){touched++;return 'accepted';}});
 const original={...row,status:'pending'};
 assert.throws(()=>requireCollaborationInsert([Object.create(row)],'owner-a',{status:'accepted'}),/could not be verified/);
 assert.throws(()=>requireCollaborationInsert([getter],'owner-a',{status:'accepted'}),/could not be verified/);
 assert.throws(()=>requireCollaborationUpdate(row,original,payload),/could not be verified/);
 assert.throws(()=>requireCollaborationUpdate(getter,original,{status:'accepted'}),/could not be verified/);
 assert.throws(()=>requireTeamRoleReceipt(Object.create({...member,role:'admin'}),member,'admin'),/could not be verified/);
 assert.throws(()=>requireTeamRemovalReceipt({removed:true,team_id:member.team_id,user_id:member.user_id},Object.create(member)),/could not be verified/);
 assert.equal(touched,0);
});

test('directory publication confirms the exact owner, consent, name and bio', () => {
  const patch = directoryProfilePatch(true, ' Ana ', 'Researcher', null);
  const row = { user_id: 'a', display_name: 'Ana', about: 'Researcher', visible: true };
  assert.equal(requireDirectoryReceipt(row, 'a', patch), row);
  for (const mismatch of [{user_id:'b'}, {visible:false}, {display_name:'Other'}, {about:'Old'}]) {
    assert.throws(() => requireDirectoryReceipt({...row,...mismatch}, 'a', patch));
  }
  assert.throws(() => directoryProfilePatch(true, ' ', '', null));
});

test('hiding never saves draft fields and requires a versioned published profile', () => {
  const profile = {visible:true, updated_date:'2026-12-01T00:00:00Z'};
  const patch = directoryProfilePatch(false, '', 'unsaved text', profile);
  assert.deepEqual(patch, {visible:false});
  assert.throws(() => directoryProfilePatch(false, '', '', null));
  assert.throws(() => directoryProfilePatch(false, '', '', {visible:true}));
  assert.throws(() => requireDirectoryReceipt({user_id:'a', visible:true}, 'a', patch));
  assert.ok(requireDirectoryReceipt({user_id:'a', visible:false}, 'a', patch));
});
