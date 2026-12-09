import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCommunityReportFeedback, parseCommunityReportFeedback } from '../src/lib/community-report.mjs';

const reporterId = 'c0000000-0000-4000-8000-000000000001';
const authorId = 'c0000000-0000-4000-8000-000000000002';
const postId = 'c0000000-0000-4000-8000-000000000003';

test('community report becomes an owner-bound, traceable support queue receipt', () => {
  const report = buildCommunityReportFeedback({
    postId, postOwnerId: authorId, reporterId, category: 'Harassment or abuse', details: '  Repeated insults  ',
  });
  assert.equal(report.category, 'experience');
  assert.deepEqual(parseCommunityReportFeedback(report.body), {
    postId, postOwnerId: authorId, reason: 'Harassment or abuse', details: 'Repeated insults',
  });
  assert.equal(parseCommunityReportFeedback('Ordinary experience feedback'), null);
});

test('community reports reject self reports, invalid identities, categories and oversized detail', () => {
  assert.throws(() => buildCommunityReportFeedback({ postId, postOwnerId: reporterId, reporterId, category: 'Other' }), /own post/);
  assert.throws(() => buildCommunityReportFeedback({ postId: 'not-an-id', postOwnerId: authorId, reporterId, category: 'Other' }), /valid post/);
  assert.throws(() => buildCommunityReportFeedback({ postId, postOwnerId: authorId, reporterId, category: 'bypass' }), /supported report reason/);
  assert.throws(() => buildCommunityReportFeedback({ postId, postOwnerId: authorId, reporterId, category: 'Other', details: 'x'.repeat(2001) }), /2,000 characters/);
  assert.equal(parseCommunityReportFeedback('Community post report\nPost ID: bad\nPost author ID: bad\nReason: Other\nDetails: nope'), null);
});

test('community report UI submits through the private existing feedback queue and retains report receipts', () => {
  const source = readFileSync(new URL('../src/pages/CollaborationTools.jsx', import.meta.url), 'utf8');
  assert.match(source, /row\.user_id !== user\.id[\s\S]*Report post/);
  assert.match(source, /reporterId: ownerId/);
  assert.match(source, /await insert\("eylo_feedback", report\)/);
  assert.match(source, /Report submitted to the private support queue/);
  assert.match(source, /Community report · \{row\.status\}/);
  assert.match(source, /!parseCommunityReportFeedback\(row\.body\)[\s\S]*Delete my feedback/);
});

test('existing database policies keep reports private to their reporter and authorized administrators', () => {
  const migration = readFileSync(new URL('../supabase/migrations/20261113180517_complete_workspace_products.sql', import.meta.url), 'utf8');
  assert.match(migration, /create policy feedback_read on public\.eylo_feedback for select to authenticated using\(user_id=auth\.uid\(\) or private\.eylo_is_admin\(\)\)/);
  assert.match(migration, /create policy feedback_insert on public\.eylo_feedback for insert to authenticated with check\(user_id=auth\.uid\(\) and status='submitted'\)/);
  assert.match(migration, /p_action not in\([^\n]*'eylo_feedback'/);
});
