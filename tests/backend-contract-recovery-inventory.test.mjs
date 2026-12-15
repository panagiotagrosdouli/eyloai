// Source-level recovery mapping. No database connection or migration application.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const plan = JSON.parse(read('supabase/migration-review-plan.json'));
const contract = read('scripts/backend-contract-readiness.sql');
const sources = [
  ['20261130100000_atomic_workflows.sql', [
    'public.accept_eylo_team_invite(uuid)',
    'public.set_eylo_team_member_role(uuid,uuid,text)',
    'public.remove_eylo_team_member(uuid,uuid)',
    'public.complete_recurring_life_task(uuid,timestamptz)',
  ]],
  ['20261130113000_atomic_research_project.sql', ['public.create_research_project_with_papers(text,text,text,jsonb)']],
  ['20261202120000_eyra_explicit_memory.sql', [
    'public.set_eyra_memory_consent(boolean)', 'public.search_eyra_memory(text,integer)',
    'public.eyra_memory_preferences', 'public.eyra_memories',
  ]],
  ['20261203220000_eyra_memory_update_consent.sql', []],
  ['20261204150000_peer_review_authorization_and_revisions.sql', ['authorization_connection_id']],
  ['20261204170000_personalized_onboarding_goals.sql', []],
  ['20261204190000_universal_learning_search.sql', ['public.search_learning_records(text,text,integer,integer)']],
  ['20261204200000_supervision_first_revision_validation.sql', []],
  ['20261204210000_supervision_idempotent_submission.sql', [
    'public.submit_supervision_snapshot(uuid,uuid,text,text)', 'request_id',
  ]],
  ['20261208110000_onboarding_goal_owner_binding.sql', ['public.save_onboarding_life_goal(uuid,text,text)']],
];

test('all 14 backend contract objects map uniquely to reviewed migration sources', () => {
  const expected = [...contract.matchAll(/\('([^']+)'\)/g)].map(match => match[1]);
  const mapped = sources.flatMap(([, objects]) => objects);
  assert.equal(mapped.length, 14);
  assert.equal(new Set(mapped).size, 14);
  assert.deepEqual([...mapped].sort(), [...new Set(expected)].sort());
  assert.equal(plan.remote_application_authorized, false);
});

test('each mapped source and related follow-up is pinned and ordered in the canonical local plan', () => {
  let last = -1;
  for (const [file, objects] of sources) {
    const index = plan.canonical_local_order.indexOf(file);
    assert.ok(index > last, file);
    last = index;
    const records = plan.files.filter(record => record.name === file);
    assert.equal(records.length, 1, file);
    const bytes = readFileSync(new URL('../supabase/migrations/' + file, import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), records[0].sha256, file);
    const sql = bytes.toString('utf8').toLowerCase();
    for (const object of objects) {
      const identifier = object.split('(')[0];
      assert.ok(sql.includes(identifier), file + ': ' + identifier);
    }
  }
});
