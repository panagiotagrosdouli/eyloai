import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const migration = read('supabase/migrations/20261130100000_atomic_workflows.sql');
const repository = read('src/services/supabase-entities.js');
const collaboration = read('src/pages/CollaborationTools.jsx');
const recurrenceSqlTest = read('tests/integration/complete-products-postgres.sql');

test('team invite acceptance authorizes the recipient and joins inside one RPC transaction', () => {
  assert.match(migration, /drop policy if exists invites_accept/);
  assert.match(migration, /drop policy if exists members_join/);
  assert.match(migration, /recipient_id = caller[\s\S]*for update/);
  assert.match(migration, /update public\.eylo_team_invites set status = 'accepted'/);
  assert.match(migration, /insert into public\.eylo_team_members/);
  assert.match(migration, /return jsonb_build_object\('invite', to_jsonb\(invite\), 'member', to_jsonb\(member\)\)/);
  assert.match(collaboration, /acceptTeamInvitation\(requireSupabase\(\),\s*\{/);
  assert.equal((collaboration.match(/acceptTeamInvitation\(requireSupabase\(\),/g) || []).length, 1);
  assert.doesNotMatch(collaboration, /rpc\("accept_eylo_team_invite"/);
  assert.match(read('src/lib/atomic-workflow-receipts.mjs'), /verifyTeamInvitationAcceptanceReceipt/);
  assert.match(migration, /private\.eylo_team_admin\(p_team_id\)/);
  assert.match(collaboration, /rpc\("set_eylo_team_member_role"/);
  assert.match(migration, /create or replace function public\.remove_eylo_team_member/);
  assert.match(migration, /caller <> p_member_user_id and not private\.eylo_team_admin\(p_team_id\)/);
  assert.match(migration, /revoke delete on public\.eylo_team_members from authenticated/);
  assert.match(collaboration, /rpc\("remove_eylo_team_member"/);
  assert.match(recurrenceSqlTest, /team owner removes the selected membership/);
});

test('recurring task completion is owner scoped, idempotent and creates the next task in the transaction', () => {
  assert.match(migration, /where id = p_task_id and user_id = caller[\s\S]*for update/);
  assert.match(migration, /p_expected_updated_date/);
  assert.match(migration, /recurrence_parent_id/);
  assert.match(migration, /exception when unique_violation/);
  assert.match(repository, /rpc\('complete_recurring_life_task'/);
  assert.match(read('src/pages/Life.jsx'), /LifeTask\.completeRecurrence/);
  assert.match(read('src/pages/Habits.jsx'), /LifeTask\.completeRecurrence/);
  assert.match(read('src/pages/StudyPlanner.jsx'), /LifeTask\.completeRecurrence/);
  assert.match(recurrenceSqlTest, /recurrence completion retry is idempotent/);
});

test('atomic RPC results are discarded if the authenticated account changed while the RPC was in flight', () => {
  assert.match(repository, /rpc\('create_research_project_with_papers'[\s\S]*?await getUsableSession\(\{ required: true, validate: true, expectedUserId: user\.id \}\)[\s\S]*?requireResearchProjectReceipt/);
  assert.match(repository, /rpc\('complete_recurring_life_task'[\s\S]*?await getUsableSession\(\{ required: true, validate: true, expectedUserId: user\.id \}\)[\s\S]*?requireRecurringTaskReceipt/);
  assert.match(collaboration, /acceptTeamInvitation\(requireSupabase\(\),\s*\{/);
  assert.match(collaboration, /requireAcceptedTeamInviteReceipt\(accepted,/);
});
