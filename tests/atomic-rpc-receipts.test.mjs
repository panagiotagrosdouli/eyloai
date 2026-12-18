import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  requireAcceptedTeamInviteReceipt,
  requireRecurringTaskReceipt,
  requireResearchProjectReceipt,
} from '../src/lib/atomic-rpc-receipts.mjs';

const owner = 'user-a';

test('team invitation success requires the joined invitation and matching membership receipt', () => {
  const receipt = {
    invite: { id: 'invite-1', team_id: 'team-1', recipient_id: owner, status: 'joined' },
    member: { id: '50000000-0000-4000-8000-000000000001', team_id: 'team-1', user_id: owner, role: 'member' },
  };
  assert.equal(requireAcceptedTeamInviteReceipt(receipt, {
    inviteId: 'invite-1', teamId: 'team-1', recipientId: owner,
  }), receipt);
  for (const mutate of [
    data => { data.invite.status = 'accepted'; },
    data => { delete data.member.id; },
    data => { data.member.id = 'not-a-uuid'; },
    data => { data.member.role = 'owner'; },
    data => { data.invite.id = 'other'; },
    data => { data.member.team_id = 'other'; },
    data => { data.member.user_id = 'user-b'; },
  ]) {
    const bad = structuredClone(receipt);
    mutate(bad);
    assert.throws(() => requireAcceptedTeamInviteReceipt(bad, {
      inviteId: 'invite-1', teamId: 'team-1', recipientId: owner,
    }), error => ['RPC_RECEIPT_INVALID', 'ENTITY_OWNER_MISMATCH'].includes(error.code));
  }
});

test('recurring task success validates completion and the exact next occurrence', () => {
  const receipt = {
    completed: { id: '10000000-0000-4000-8000-000000000001', user_id: owner, data: { status: 'done', recurrence: 'weekly', due_date: '2026-12-02' } },
    next: { id: '10000000-0000-4000-8000-000000000002', user_id: owner, data: {
      status: 'todo', recurrence: 'weekly', recurrence_parent_id: '10000000-0000-4000-8000-000000000001',
      recurrence_instance_date: '2026-12-09', due_date: '2026-12-09',
    } },
  };
  assert.equal(requireRecurringTaskReceipt(receipt, { taskId: '10000000-0000-4000-8000-000000000001', ownerId: owner }), receipt);
  const badOwner = structuredClone(receipt);
  badOwner.next.user_id = 'user-b';
  assert.throws(() => requireRecurringTaskReceipt(badOwner, { taskId: '10000000-0000-4000-8000-000000000001', ownerId: owner }), error => error.code === 'ENTITY_OWNER_MISMATCH');
  const badDate = structuredClone(receipt);
  badDate.next.data.due_date = '2026-12-10';
  assert.throws(() => requireRecurringTaskReceipt(badDate, { taskId: '10000000-0000-4000-8000-000000000001', ownerId: owner }), error => error.code === 'RPC_RECEIPT_INVALID');
  const missingNext = structuredClone(receipt);
  missingNext.next = null;
  assert.throws(() => requireRecurringTaskReceipt(missingNext, { taskId: '10000000-0000-4000-8000-000000000001', ownerId: owner }), error => error.code === 'RPC_RECEIPT_INVALID');
  assert.throws(() => requireRecurringTaskReceipt({ ...receipt, completed: { ...receipt.completed, id: '20000000-0000-4000-8000-000000000002' } }, {
    taskId: '10000000-0000-4000-8000-000000000001', ownerId: owner,
  }), error => error.code === 'RPC_RECEIPT_INVALID');
});

test('non-recurring task receipts require completion and no next record', () => {
  const taskId = '10000000-0000-4000-8000-000000000001';
  const receipt = { completed: { id: taskId, user_id: owner, data: { status: 'done', recurrence: 'none' } }, next: null };
  assert.equal(requireRecurringTaskReceipt(receipt, { taskId, ownerId: owner }), receipt);
  assert.throws(() => requireRecurringTaskReceipt({ ...receipt, next: {} }, { taskId, ownerId: owner }), /confirm/);
});

test('research project receipts match project owner, fields and every linked paper', () => {
  const receipt = {
    project: { id: '30000000-0000-4000-8000-000000000001', user_id: owner, data: { title: 'Protocol', goal: 'Test outcomes', status: 'active' } },
    papers: [{ id: '40000000-0000-4000-8000-000000000001', user_id: owner, data: { id: '40000000-0000-4000-8000-000000000001', project_id: '30000000-0000-4000-8000-000000000001', project_title: 'Protocol', title: 'Source paper', abstract: 'Original abstract' } }],
  };
  receipt.project.data.eyra_analysis = 'Reviewed analysis';
  receipt.project.data.evidence_papers = structuredClone(receipt.papers);
  const options = { ownerId: owner, payload: { title: 'Protocol', goal: 'Test outcomes', eyra_analysis: 'Reviewed analysis' }, paperIds: ['40000000-0000-4000-8000-000000000001'] };
  assert.equal(requireResearchProjectReceipt(receipt, options), receipt);
  for (const mutate of [
    data => { data.project.data.eyra_analysis = 'Wrong analysis'; },
    data => { delete data.project.data.evidence_papers; },
    data => { data.project.data.evidence_papers = []; },
    data => { data.project.data.evidence_papers[0].user_id = 'user-b'; },
    data => { data.project.data.evidence_papers[0].data.project_id = 'other'; },
    data => { data.project.data.evidence_papers[0].data.title = 'Forged title'; },
    data => { data.project.data.evidence_papers[0].data.abstract = 'Forged abstract'; },
  ]) {
    const bad = structuredClone(receipt);
    mutate(bad);
    assert.throws(() => requireResearchProjectReceipt(bad, options), { code: 'RPC_RECEIPT_INVALID' });
  }
  const reordered = structuredClone(receipt);
  const embeddedData = reordered.project.data.evidence_papers[0].data;
  reordered.project.data.evidence_papers[0].data = Object.fromEntries(Object.entries(embeddedData).reverse());
  assert.equal(requireResearchProjectReceipt(reordered, options), reordered);
  const foreign = structuredClone(receipt);
  foreign.papers[0].user_id = 'user-b';
  assert.throws(() => requireResearchProjectReceipt(foreign, options), error => error.code === 'ENTITY_OWNER_MISMATCH');
  const wrongPaper = structuredClone(receipt);
  wrongPaper.papers[0].data.project_id = 'other-project';
  assert.throws(() => requireResearchProjectReceipt(wrongPaper, options), error => error.code === 'RPC_RECEIPT_INVALID');
  const partial = structuredClone(receipt);
  partial.papers = [];
  assert.throws(() => requireResearchProjectReceipt(partial, options), error => error.code === 'RPC_RECEIPT_INVALID');
  const foreignProject = structuredClone(receipt);
  foreignProject.project.user_id = 'user-b';
  assert.throws(() => requireResearchProjectReceipt(foreignProject, options), error => error.code === 'ENTITY_OWNER_MISMATCH');
});

test('atomic RPC callers validate receipts instead of treating transport success as operation success', () => {
  const repository = readFileSync(new URL('../src/services/supabase-entities.js', import.meta.url), 'utf8');
  const collaboration = readFileSync(new URL('../src/pages/CollaborationTools.jsx', import.meta.url), 'utf8');
  assert.match(repository, /requireResearchProjectReceipt\(data/);
  assert.match(repository, /requireRecurringTaskReceipt\(data/);
  assert.match(collaboration, /acceptTeamInvitation\(requireSupabase\(\),\s*\{/);
  assert.match(collaboration, /requireAcceptedTeamInviteReceipt\(accepted/);
});

test('monthly recurring receipts preserve calendar month-end and reject inconsistent children', () => {
  const taskId = '10000000-0000-4000-8000-000000000001';
  const receipt = {
    completed: { id: taskId, user_id: owner, data: { status: 'done', recurrence: 'monthly', due_date: '2027-01-31' } },
    next: { id: '10000000-0000-4000-8000-000000000002', user_id: owner, data: {
      status: 'todo', recurrence: 'monthly', recurrence_parent_id: taskId,
      recurrence_instance_date: '2027-02-28', due_date: '2027-02-28',
    } },
  };
  assert.equal(requireRecurringTaskReceipt(receipt, { taskId, ownerId: owner }), receipt);
  for (const mutate of [
    data => { data.next.id = taskId; },
    data => { data.next.data.status = 'done'; },
    data => { data.next.data.recurrence_parent_id = data.next.id; },
    data => { data.next.data.recurrence_instance_date = '2027-03-01'; },
    data => { data.completed.data.due_date = '2027-02-30'; },
  ]) {
    const bad = structuredClone(receipt);
    mutate(bad);
    assert.throws(() => requireRecurringTaskReceipt(bad, { taskId, ownerId: owner }), { code: 'RPC_RECEIPT_INVALID' });
  }
});

test('atomic RPC receipts fail closed when the caller has no explicit account identity', () => {
  const invite = {
    invite: { id: 'invite-1', team_id: 'team-1', status: 'joined' },
    member: { id: '50000000-0000-4000-8000-000000000001', team_id: 'team-1', role: 'member' },
  };
  const taskId = '10000000-0000-4000-8000-000000000001';
  const task = { completed: { id: taskId, data: { status: 'done' } }, next: null };
  const project = { project: { id: '30000000-0000-4000-8000-000000000001', data: {} }, papers: [] };
  for (const ownerId of [undefined, null, '', ' ', ' padded ', 42]) {
    assert.throws(() => requireAcceptedTeamInviteReceipt(invite, {
      inviteId: 'invite-1', teamId: 'team-1', recipientId: ownerId,
    }), { code: 'ENTITY_OWNER_MISMATCH' });
    assert.throws(() => requireRecurringTaskReceipt(task, { taskId, ownerId }), { code: 'ENTITY_OWNER_MISMATCH' });
    assert.throws(() => requireResearchProjectReceipt(project, { ownerId }), { code: 'ENTITY_OWNER_MISMATCH' });
  }
});

test('team receipt requires explicit expected invitation and team identities', () => {
  const receipt = {
    invite: { recipient_id: owner, status: 'joined' },
    member: { id: '50000000-0000-4000-8000-000000000001', user_id: owner, role: 'member' },
  };
  assert.throws(() => requireAcceptedTeamInviteReceipt(receipt, { recipientId: owner }), { code: 'RPC_RECEIPT_INVALID' });
});
