import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('analytics forward migration repairs the profile schema without editing historical migrations', async () => {
  const [schema, previous, correction, planText] = await Promise.all([
    read('supabase/migrations/20260803_eylo_core_entities.sql'),
    read('supabase/migrations/20260817090600_analytics_rpc_boundary.sql'),
    read('supabase/migrations/20261203123000_analytics_canonical_profiles.sql'),
    read('supabase/migration-review-plan.json'),
  ]);
  const plan = JSON.parse(planText);

  assert.match(schema, /create table if not exists public\.profiles\s*\([\s\S]*?user_id uuid primary key[\s\S]*?data jsonb[\s\S]*?created_date timestamptz/i);
  assert.match(previous, /where id = requester/);
  assert.match(correction, /create or replace function private\.get_workspace_analytics_internal\(\)/i);
  assert.match(correction, /profile\.user_id = requester/);
  assert.match(correction, /profile\.data ->> 'organization'/);
  assert.match(correction, /profile\.data ->> 'full_name'/);
  assert.doesNotMatch(correction, /where id = requester|nullif\(organization, ''\)|nullif\(full_name, ''\)/);
  assert.ok(plan.canonical_local_order.includes('20261203123000_analytics_canonical_profiles.sql'));
  assert.equal(plan.remote_application_authorized, false);
});

test('analytics migration keeps monitoring service-role privileges explicit', async () => {
  const migration = await read('supabase/migrations/20261203123000_analytics_canonical_profiles.sql');
  assert.match(migration, /grant select, insert, update, delete\s+on public\.watchlists, public\.monitoring_discoveries, public\.notifications\s+to service_role;/i);
  assert.doesNotMatch(migration, /\b(drop table|truncate|delete from)\b/i);
});
