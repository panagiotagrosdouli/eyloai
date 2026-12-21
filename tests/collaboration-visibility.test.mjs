import test from 'node:test';
import assert from 'node:assert/strict';
import { visiblePeerRecords } from '../src/lib/peer-review-boundary.mjs';
import { invitationBlocker } from '../src/lib/collaboration-receipts.mjs';

const grant = {id:'g', user_id:'a', recipient_id:'r', status:'accepted'};
const manuscript = {id:'m', user_id:'a', reviewer_id:'r', authorization_connection_id:'g'};
const draft = {id:'d', submission_id:'m', user_id:'r', status:'draft'};
const final = {...draft, id:'f', status:'submitted'};
const feedback = [draft, final, {...final, user_id:'other'}, {...final, submission_id:'other'}, null];

test('reviewer access is bound to the exact original grant, including after reconnection', () => {
  const hidden = {eylo_peer_submissions:[], eylo_peer_reviews:[]};
  for (const grants of [[], [grant, grant], [{...grant, id:'new'}], [{...grant, status:'revoked'}]]) {
    assert.deepEqual(visiblePeerRecords([manuscript], feedback, grants, 'r'), hidden);
  }
  assert.deepEqual(visiblePeerRecords([manuscript], feedback, [grant], 'other'), hidden);
  assert.deepEqual(visiblePeerRecords([manuscript, manuscript], feedback, [grant], 'r'), hidden);
  assert.deepEqual(visiblePeerRecords([manuscript], feedback, [grant], 'r').eylo_peer_reviews, [draft, final]);
});

test('author retains submitted feedback, never reviewer drafts or unrelated rows', () => {
  assert.deepEqual(visiblePeerRecords([manuscript], feedback, [], 'a'), {
    eylo_peer_submissions:[manuscript], eylo_peer_reviews:[final],
  });
});

test('invitation eligibility follows management, directory consent and team-specific pending invitations', () => {
  const data = {
    eylo_teams:[{id:'t', user_id:'a'}],
    eylo_directory:[{user_id:'r', visible:true}],
    eylo_team_members:[{team_id:'t', user_id:'admin', role:'admin'}],
    eylo_team_invites:[{team_id:'other', recipient_id:'r', status:'pending'}],
  };
  const check = (actor = 'a') => invitationBlocker(data, 't', 'r', actor);
  assert.equal(check(), '');
  assert.equal(check('admin'), '');
  assert.match(check('stranger'), /administrator/);
  data.eylo_directory[0].visible = false;
  assert.match(check(), /visible/);
  data.eylo_directory[0].visible = true;
  data.eylo_team_invites[0].team_id = 't';
  assert.match(check(), /pending/);
  data.eylo_team_invites[0].status = 'declined';
  assert.equal(check(), '');
  data.eylo_team_members.push({team_id:'t', user_id:'r', role:'member'});
  assert.match(check(), /already belongs/);
});
