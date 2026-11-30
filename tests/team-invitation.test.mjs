import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { acceptTeamInvitation } from '../src/lib/team-invitation.mjs';

const receipt = {
  status: 'joined', invite_id: 'invite-1', team_id: 'team-1',
  member_id: 'member-1', replayed: false,
};

test('team join calls one atomic RPC and requires the matching persistence receipt', async () => {
  const calls = [];
  const result = await acceptTeamInvitation({
    async rpc(name, args) {
      calls.push({ name, args });
      return { data: receipt, error: null };
    },
  }, 'invite-1', 'team-1');

  assert.deepEqual(calls, [{ name: 'accept_team_invitation', args: { p_invite_id: 'invite-1' } }]);
  assert.equal(result.member_id, 'member-1');
});

test('team join rejects missing, mismatched and failed database receipts', async () => {
  for (const data of [null, { ...receipt, invite_id: 'other' }, { ...receipt, team_id: 'other' }, { ...receipt, member_id: '' }]) {
    await assert.rejects(acceptTeamInvitation({ rpc: async () => ({ data, error: null }) }, 'invite-1', 'team-1'));
  }
  await assert.rejects(acceptTeamInvitation({ rpc: async () => ({ data: null, error: new Error('permission denied') }) }, 'invite-1', 'team-1'), /permission denied/);
});

test('collaboration UI uses the atomic join RPC instead of split invite and member writes', async () => {
  const source = await readFile(new URL('../src/pages/CollaborationTools.jsx', import.meta.url), 'utf8');
  assert.match(source, /acceptTeamInvitation\(/);
  assert.doesNotMatch(source, /update\("eylo_team_invites", row,\s*\{\s*status: "accepted"/);
  assert.doesNotMatch(source, /insert\("eylo_team_members"/);
});
