import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatSupervisionRevisionTitle, nextSupervisionRevision, parseSupervisionRevisionTitle, ownSupervisionSubmissions, prepareSupervisionAttempt, verifySupervisionReceipt } from '../src/lib/supervision-revisions.mjs';

test('supervision revisions increment only within the same author-selected contact and title', () => {
  const records = [
    { reviewer_id: 'supervisor-a', title: formatSupervisionRevisionTitle('Thesis chapter', 1) },
    { reviewer_id: 'supervisor-a', title: formatSupervisionRevisionTitle('Thesis chapter', 3) },
    { reviewer_id: 'supervisor-b', title: formatSupervisionRevisionTitle('Thesis chapter', 7) },
    { reviewer_id: 'supervisor-a', title: formatSupervisionRevisionTitle('Different paper', 9) },
  ];
  assert.equal(nextSupervisionRevision(records, 'supervisor-a', ' Thesis chapter '), 4);
  assert.equal(nextSupervisionRevision(records, 'supervisor-b', 'Thesis chapter'), 8);
  assert.equal(nextSupervisionRevision(records, 'supervisor-a', 'New manuscript'), 1);
  assert.deepEqual(parseSupervisionRevisionTitle(records[1].title), { version: 3, baseTitle: 'Thesis chapter' });
});

test('supervision titles have bounded revision metadata', () => {
  assert.throws(() => formatSupervisionRevisionTitle('', 1), /title/);
  assert.throws(() => formatSupervisionRevisionTitle('Chapter', 0), /revision/);
  assert.throws(() => formatSupervisionRevisionTitle('x'.repeat(161), 1), /title/);
  assert.equal(parseSupervisionRevisionTitle('normal peer review title'), null);
});

test('Academic Supervisor workflow uses accepted-contact snapshots and starts a revision from submitted feedback', () => {
  const ui = readFileSync(new URL('../src/pages/CollaborationTools.jsx', import.meta.url), 'utf8');
  assert.match(ui, /Academic supervision revision/);
  assert.match(ui, /formatSupervisionRevisionTitle\(submissionTitle, supervisionVersion\)/);
  assert.match(ui, /row\.reviewer_id\);[\s\S]*setSupervisionMode\(true\)/);
  assert.match(ui, /Start next revision from this snapshot/);
  assert.match(ui, /cannot verify that contact’s academic role or institutional affiliation/);
});

test('incoming reviewer snapshots cannot advance the author revision sequence', () => {
  const title = formatSupervisionRevisionTitle('Chapter', 9);
  const own = ownSupervisionSubmissions([{ user_id: 'other', reviewer_id: 'contact', title }, { user_id: 'author', reviewer_id: 'contact', title: formatSupervisionRevisionTitle('Chapter', 1) }], 'author');
  assert.equal(own.length, 1);
  assert.equal(nextSupervisionRevision(own, 'contact', 'Chapter'), 2);
  assert.deepEqual(ownSupervisionSubmissions(own, ''), []);
  assert.throws(() => formatSupervisionRevisionTitle('Chapter\nTwo', 1), /title/);
});

test('database rejects skipped first revisions and never recycles a deleted revision number', () => {
  const migration = readFileSync(new URL('../supabase/migrations/20261204200000_supervision_first_revision_validation.sql', import.meta.url), 'utf8');
  const integration = readFileSync(new URL('../tests/integration/complete-products-postgres.sql', import.meta.url), 'utf8');
  assert.match(migration, /if requested = 1 then[\s\S]*do nothing[\s\S]*else[\s\S]*last_version\+1=requested/i);
  assert.match(integration, /First supervision revision accepted a number greater than one/);
  assert.match(integration, /delete from eylo_peer_submissions where id='a0000000-0000-4000-8000-000000000032'/);
  assert.match(integration, /deleted revision number is not reused/);
});

test('supervision retries reuse a request ID and return the exact committed snapshot', () => {
  const migration = readFileSync(new URL('../supabase/migrations/20261204210000_supervision_idempotent_submission.sql', import.meta.url), 'utf8');
  const service = readFileSync(new URL('../src/services/supervision-submissions.js', import.meta.url), 'utf8');
  const ui = readFileSync(new URL('../src/pages/CollaborationTools.jsx', import.meta.url), 'utf8');
  const postgresRunner = readFileSync(new URL('../scripts/integration/test-local-postgres.py', import.meta.url), 'utf8');
  assert.match(migration, /unique index if not exists eylo_peer_submissions_request_identity_idx/);
  assert.match(migration, /pg_advisory_xact_lock/);
  assert.match(migration, /where user_id=owner_id and request_id=p_request_id/);
  assert.match(migration, /return pg_catalog\.to_jsonb\(saved\)/);
  assert.match(migration, /grant execute on function public\.submit_supervision_snapshot\(uuid, uuid, text, text\) to authenticated/i);
  assert.match(service, /verifySupervisionReceipt\(data, attempt, expectedOwnerId\)/);
  assert.match(ui, /submissionRequestId\.current \|\| crypto\.randomUUID\(\)/);
  assert.match(ui, /submissionRequestId\.current = null;[\s\S]*setSubmissionTitle\(""\)/);
  assert.match(postgresRunner, /concurrent_supervision_submission/);
  assert.match(postgresRunner, /submission_ids\[0\] != submission_ids\[1\]/);
  assert.match(postgresRunner, /Concurrent supervision retries did not return one snapshot identity/);
});

test('supervision retries preserve exact request identity and reject ambiguous receipts',()=>{
  const owner='00000000-0000-4000-8000-000000000001', reviewerId='00000000-0000-4000-8000-000000000002', requestId='00000000-0000-4000-8000-000000000003';
  const attempt=prepareSupervisionAttempt({requestId,reviewerId,title:formatSupervisionRevisionTitle('Chapter',1),content:'Draft'},owner);
  const row={id:'00000000-0000-4000-8000-000000000004',user_id:owner,request_id:requestId,reviewer_id:reviewerId,title:attempt.title,content:attempt.content,authorization_connection_id:'00000000-0000-4000-8000-000000000005'};
  assert.equal(Object.isFrozen(attempt),true);
  assert.equal(nextSupervisionRevision([row],reviewerId,'Chapter'),2);
  assert.equal(attempt.title,formatSupervisionRevisionTitle('Chapter',1));
  assert.deepEqual(verifySupervisionReceipt(row,attempt,owner),row);
  assert.deepEqual(verifySupervisionReceipt([row],attempt,owner),row);
  for(const bad of [[],[row,row],{...row,title:formatSupervisionRevisionTitle('Chapter',2)},{...row,authorization_connection_id:null},{...row,content:'changed'},{...row,user_id:reviewerId}]) assert.throws(()=>verifySupervisionReceipt(bad,attempt,owner),/could not be verified/);
  assert.throws(()=>prepareSupervisionAttempt({...attempt,content:'x'.repeat(50001)},owner),/permitted limits/);
  assert.throws(()=>prepareSupervisionAttempt({...attempt,reviewerId:owner},owner),/identity/);
  const ui=readFileSync(new URL('../src/pages/CollaborationTools.jsx',import.meta.url),'utf8');
  assert.match(ui,/attempt = submissionAttempt.current \|\| prepareSupervisionAttempt/);
  assert.match(ui,/await submitSupervisionSnapshot\(attempt, ownerId\)/);
  assert.match(ui,/readOnly=\{Boolean\(pendingSubmission\)\}/);
});
