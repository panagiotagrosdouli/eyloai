import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canReviewSnapshot, preparePeerReview, verifyPeerReviewReceipt } from '../src/lib/peer-review-boundary.mjs';
const submission = {id:'s',user_id:'author',reviewer_id:'reviewer',authorization_connection_id:'c'};
const connection = {id:'c',user_id:'author',recipient_id:'reviewer',status:'accepted'};
const review = {id:'r',user_id:'reviewer',submission_id:'s',status:'draft',summary:'Feedback',strengths:'Methods',concerns:'Bias',updated_date:'2026-12-13T10:00:00Z'};
test('review access requires the exact accepted grant and assigned reviewer',()=>{
  assert.equal(canReviewSnapshot(submission,[connection],'reviewer'),true);
  for(const [row,connections,owner] of [[submission,[{...connection,id:'new-grant'}],'reviewer'],[submission,[{...connection,status:'disconnected'}],'reviewer'],[submission,[connection],'author'],[submission,[{...connection,recipient_id:'other'}],'reviewer'],[{...submission,authorization_connection_id:null},[connection],'reviewer']]) assert.equal(canReviewSnapshot(row,connections,owner),false);
});
test('review payload validates final summary, original draft and exact authorization',()=>{
  const patch=preparePeerReview(review,submission,[connection],'reviewer','submitted');
  assert.deepEqual(patch,{summary:'Feedback',strengths:'Methods',concerns:'Bias',status:'submitted'});
  assert.throws(()=>preparePeerReview({...review,summary:' '},submission,[connection],'reviewer','submitted'),/summary/);
  assert.throws(()=>preparePeerReview({...review,status:'submitted'},submission,[connection],'reviewer','draft'),/private draft/);
  assert.throws(()=>preparePeerReview({...review,concerns:'x'.repeat(4001)},submission,[connection],'reviewer','draft'),/oversized/);
  assert.throws(()=>preparePeerReview({...review,submission_id:'other'},submission,[connection],'reviewer','draft'),/authorization/);
  assert.throws(()=>preparePeerReview({...review,user_id:'other'},submission,[connection],'reviewer','draft'),/private draft/);
});
test('review receipt must confirm exact content, reviewer, submission, status and identity',()=>{
  const patch=preparePeerReview(review,submission,[connection],'reviewer','submitted');
  const expected={ownerId:'reviewer',submissionId:'s',reviewId:'r',patch};
  const row={...review,...patch};
  assert.deepEqual(verifyPeerReviewReceipt([row],expected),row);
  for(const rows of [[],[row,row],[{...row,status:'draft'}],[{...row,summary:'changed'}],[{...row,user_id:'other'}],[{...row,submission_id:'other'}],[{...row,id:'wrong'}],[{...row,updated_date:null}]]) assert.throws(()=>verifyPeerReviewReceipt(rows,expected),/could not be verified/);
});
test('review UI uses revision-bound writes and pauses ambiguous saves',()=>{
  const source=readFileSync(new URL('../src/pages/CollaborationTools.jsx',import.meta.url),'utf8');
  assert.match(source,/eq\("submission_id", review.submission_id\)\.eq\("status", "draft"\)\.eq\("updated_date", review.updated_date\)/);
  assert.match(source,/verifyPeerReviewReceipt\(rows,/);
  assert.match(source,/setReviewPaused\(true\)/);
  assert.match(source,/Copy unsaved feedback first/);
});


test('ambiguous grants and malformed review records fail closed', () => {
  for (const connections of [null, {}, [null], [connection, connection],
    [connection, {...connection, status: 'disconnected'}],
    [Object.assign([], connection)]]) {
    assert.equal(canReviewSnapshot(submission, connections, 'reviewer'), false);
  }
  for (const patch of [{id: ['s']}, {user_id: null}, {authorization_connection_id: ['c']}, {id: ' '}]) {
    assert.equal(canReviewSnapshot({...submission, ...patch}, [connection], 'reviewer'), false);
  }
  assert.equal(canReviewSnapshot(submission, [null, connection], 'reviewer'), true);
  assert.throws(() => preparePeerReview(Object.assign([], review), submission, [connection], 'reviewer', 'draft'), /authorization/);
  const patch = preparePeerReview(review, submission, [connection], 'reviewer', 'submitted');
  const expected = {ownerId:'reviewer', submissionId:'s', reviewId:'r', patch};
  assert.throws(() => verifyPeerReviewReceipt([Object.assign([], review, patch)], expected), /could not be verified/);
  assert.deepEqual(verifyPeerReviewReceipt([{...review, ...patch}], expected), {...review, ...patch});
});
