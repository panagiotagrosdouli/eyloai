import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  acceptTeamInvitation,
  verifyRecurringTaskCompletionReceipt,
  verifyResearchProjectCreationReceipt,
  verifyTeamInvitationAcceptanceReceipt,
} from '../src/lib/atomic-workflow-receipts.mjs';

const ownerId = 'a1000000-0000-4000-8000-000000000001';
const otherId = 'a1000000-0000-4000-8000-000000000002';
const teamId = 'b1000000-0000-4000-8000-000000000001';
const inviteId = 'c1000000-0000-4000-8000-000000000001';
const inviteMemberId = 'd1000000-0000-4000-8000-000000000001';
const taskId = 'e1000000-0000-4000-8000-000000000001';
const nextTaskId = 'e1000000-0000-4000-8000-000000000002';
const projectId = 'f1000000-0000-4000-8000-000000000001';
const paperA = 'f2000000-0000-4000-8000-000000000001';
const paperB = 'f2000000-0000-4000-8000-000000000002';

const inviteReceipt = {
  invite: { id: inviteId, team_id: teamId, recipient_id: ownerId, status: 'joined' },
  member: { id: inviteMemberId, team_id: teamId, user_id: ownerId, role: 'member' },
};

function recurringReceipt(overrides = {}) {
  return {
    completed: { id: taskId, user_id: ownerId, data: { status: 'done', recurrence: 'daily', due_date: '2026-12-01' } },
    next: { id: nextTaskId, user_id: ownerId, data: {
      status: 'todo', recurrence: 'daily', recurrence_parent_id: taskId,
      recurrence_instance_date: '2026-12-02', due_date: '2026-12-02',
    } },
    ...overrides,
  };
}

function projectReceipt() {
  return {
    project: { id: projectId, user_id: ownerId, data: { title: 'A project' } },
    papers: [paperA, paperB].map(id => ({
      id, user_id: ownerId, data: { id, project_id: projectId, title: 'Saved paper' },
    })),
  };
}

test('team acceptance validates the exact current invite/member receipt', () => {
  assert.deepEqual(verifyTeamInvitationAcceptanceReceipt(inviteReceipt, { inviteId, teamId, ownerId }), inviteReceipt);
});

test('team acceptance rejects absent, incomplete, mismatched or foreign receipts', () => {
  const invalid = [
    null,
    { invite: inviteReceipt.invite },
    { ...inviteReceipt, invite: { ...inviteReceipt.invite, id: otherId } },
    { ...inviteReceipt, invite: { ...inviteReceipt.invite, team_id: otherId } },
    { ...inviteReceipt, invite: { ...inviteReceipt.invite, recipient_id: otherId } },
    { ...inviteReceipt, invite: { ...inviteReceipt.invite, status: 'accepted' } },
    { ...inviteReceipt, member: { ...inviteReceipt.member, user_id: otherId } },
    { ...inviteReceipt, member: { ...inviteReceipt.member, team_id: otherId } },
    { ...inviteReceipt, member: { ...inviteReceipt.member, id: 'not-a-uuid' } },
  ];
  for (const receipt of invalid) assert.throws(() => verifyTeamInvitationAcceptanceReceipt(receipt, { inviteId, teamId, ownerId }), { code: 'RPC_RECEIPT_INVALID' });
});

test('team join calls the current atomic RPC and verifies the owner before and after the write', async () => {
  const calls = [];
  const client = {
    auth: { async getUser() { return { data: { user: { id: ownerId } }, error: null }; } },
    async rpc(name, args) { calls.push({ name, args }); return { data: inviteReceipt, error: null }; },
  };
  assert.deepEqual(await acceptTeamInvitation(client, { inviteId, teamId, ownerId }), inviteReceipt);
  assert.deepEqual(calls, [{ name: 'accept_eylo_team_invite', args: { p_invite_id: inviteId } }]);

  let checks = 0;
  const switched = {
    auth: { async getUser() {
      checks += 1;
      return { data: { user: { id: checks === 1 ? ownerId : otherId } }, error: null };
    } },
    async rpc() { return { data: inviteReceipt, error: null }; },
  };
  await assert.rejects(acceptTeamInvitation(switched, { inviteId, teamId, ownerId }), { code: 'ENTITY_OWNER_CHANGED' });
});

test('team join rejects malformed RPC data and never treats transport success as a membership receipt', async () => {
  const client = {
    auth: { async getUser() { return { data: { user: { id: ownerId } }, error: null }; } },
    async rpc() { return { data: null, error: null }; },
  };
  await assert.rejects(acceptTeamInvitation(client, { inviteId, teamId, ownerId }), { code: 'RPC_RECEIPT_INVALID' });
  client.rpc = async () => ({ data: null, error: new Error('RPC denied') });
  await assert.rejects(acceptTeamInvitation(client, { inviteId, teamId, ownerId }), /RPC denied/);
});

test('recurring task receipt verifies completed identity, done state, and the next occurrence', () => {
  assert.deepEqual(verifyRecurringTaskCompletionReceipt(recurringReceipt(), { taskId, ownerId }), recurringReceipt());
  const monthEnd = recurringReceipt({
    completed: { id: taskId, user_id: ownerId, data: { status: 'done', recurrence: 'monthly', due_date: '2027-01-31' } },
    next: { id: nextTaskId, user_id: ownerId, data: {
      status: 'todo', recurrence: 'monthly', recurrence_parent_id: taskId,
      recurrence_instance_date: '2027-02-28', due_date: '2027-02-28',
    } },
  });
  assert.equal(verifyRecurringTaskCompletionReceipt(monthEnd, { taskId, ownerId }).next.data.due_date, '2027-02-28');
});

test('recurring task receipt rejects incomplete, wrong-owner, stale, or inconsistent children', () => {
  const valid = recurringReceipt();
  const invalid = [
    null,
    { next: valid.next },
    { ...valid, completed: { ...valid.completed, id: otherId } },
    { ...valid, completed: { ...valid.completed, user_id: otherId } },
    { ...valid, completed: { ...valid.completed, data: { ...valid.completed.data, status: 'todo' } } },
    { ...valid, next: null },
    { ...valid, next: { ...valid.next, user_id: otherId } },
    { ...valid, next: { ...valid.next, data: { ...valid.next.data, status: 'done' } } },
    { ...valid, next: { ...valid.next, data: { ...valid.next.data, recurrence_parent_id: otherId } } },
    { ...valid, next: { ...valid.next, data: { ...valid.next.data, due_date: '2026-12-08' } } },
    { ...valid, next: { ...valid.next, data: { ...valid.next.data, recurrence_instance_date: '2026-12-08' } } },
    { ...valid, next: { ...valid.next, id: taskId } },
  ];
  for (const receipt of invalid) assert.throws(() => verifyRecurringTaskCompletionReceipt(receipt, { taskId, ownerId }), { code: 'RPC_RECEIPT_INVALID' });
  assert.throws(() => verifyRecurringTaskCompletionReceipt({
    completed: { id: taskId, user_id: ownerId, data: { status: 'done', recurrence: 'none' } },
    next: valid.next,
  }, { taskId, ownerId }), { code: 'RPC_RECEIPT_INVALID' });
});

test('non-recurring completion requires an explicit null next receipt', () => {
  const receipt = { completed: { id: taskId, user_id: ownerId, data: { status: 'done', recurrence: 'none' } }, next: null };
  assert.deepEqual(verifyRecurringTaskCompletionReceipt(receipt, { taskId, ownerId }), receipt);
});

test('atomic project receipt binds the project and every selected paper to the same owner/project', () => {
  assert.deepEqual(verifyResearchProjectCreationReceipt(projectReceipt(), {
    ownerId, papers: [{ paper_id: paperA }, { paper_id: paperB }],
  }), projectReceipt());
});

test('atomic project receipt rejects partial, foreign, duplicate, or unrelated paper receipts', () => {
  const valid = projectReceipt();
  const options = { ownerId, papers: [{ paper_id: paperA }, { paper_id: paperB }] };
  const invalid = [
    null,
    { ...valid, project: { ...valid.project, user_id: otherId } },
    { ...valid, papers: valid.papers.slice(0, 1) },
    { ...valid, papers: [{ ...valid.papers[0], user_id: otherId }, valid.papers[1]] },
    { ...valid, papers: [{ ...valid.papers[0], data: { ...valid.papers[0].data, project_id: otherId } }, valid.papers[1]] },
    { ...valid, papers: [valid.papers[0], { ...valid.papers[1], id: paperA, data: { ...valid.papers[1].data, id: paperA } }] },
  ];
  for (const receipt of invalid) assert.throws(() => verifyResearchProjectCreationReceipt(receipt, options), { code: 'RPC_RECEIPT_INVALID' });
  assert.throws(() => verifyResearchProjectCreationReceipt(valid, {
    ownerId, papers: [{ paper_id: paperA }, { paper_id: paperA }],
  }), { code: 'RPC_RECEIPT_INVALID' });
});

test('atomic workflow UI validates invite receipts before showing success and repositories use shared validators', async () => {
  const [collaboration, repository] = await Promise.all([
    readFile(new URL('../src/pages/CollaborationTools.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/services/supabase-entities.js', import.meta.url), 'utf8'),
  ]);
  assert.match(collaboration, /acceptTeamInvitation\(requireSupabase\(\),\s*\{/);
  assert.doesNotMatch(collaboration, /rpc\("accept_eylo_team_invite"/);
  assert.match(repository, /verifyResearchProjectCreationReceipt\(data,\s*\{ ownerId: user\.id, papers \}\)/);
  assert.match(repository, /verifyRecurringTaskCompletionReceipt\(data,\s*\{ taskId: entityId, ownerId: user\.id \}\)/);
});

test('team invitation must have valid expected identities before authentication or RPC writes', async () => {
  let authCalls = 0;
  let writes = 0;
  const client = {
    auth: { async getUser() { authCalls++; return { data: { user: { id: ownerId } }, error: null }; } },
    async rpc() { writes++; return { data: inviteReceipt, error: null }; },
  };
  for (const key of ['inviteId', 'teamId', 'ownerId']) {
    for (const value of [undefined, null, '', 'not-a-uuid', [inviteId], 42]) {
      await assert.rejects(acceptTeamInvitation(client, { inviteId, teamId, ownerId, [key]: value }), { code: 'RPC_RECEIPT_INVALID' });
    }
  }
  assert.equal(authCalls, 0);
  assert.equal(writes, 0);
  assert.deepEqual(await acceptTeamInvitation(client, { inviteId, teamId, ownerId }), inviteReceipt);
  assert.equal(authCalls, 2);
  assert.equal(writes, 1);
});

test('team acceptance cannot confirm an unsupported membership role', () => {
  const expected = { inviteId, teamId, ownerId };
  for (const role of [undefined, null, 'owner', 'viewer', 'ADMIN', ['member']]) {
    const receipt = { ...inviteReceipt, member: { ...inviteReceipt.member, role } };
    assert.throws(() => verifyTeamInvitationAcceptanceReceipt(receipt, expected), { code: 'RPC_RECEIPT_INVALID' });
  }
  for (const role of ['admin', 'member']) {
    const receipt = { ...inviteReceipt, member: { ...inviteReceipt.member, role } };
    assert.deepEqual(verifyTeamInvitationAcceptanceReceipt(receipt, expected), receipt);
  }
});
