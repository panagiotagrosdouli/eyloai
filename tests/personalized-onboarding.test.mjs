import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Home keeps the first screen focused instead of rendering a second onboarding dashboard', () => {
  const home = read('../src/pages/Home.jsx');
  const onboarding = read('../src/components/dashboard/PersonalizedOnboarding.jsx');
  assert.doesNotMatch(home, /<PersonalizedOnboarding \/>/);
  assert.match(onboarding, /First goal/);
  assert.match(onboarding, /Skip for now/);
  assert.match(onboarding, /user_type: userType/);
  assert.match(onboarding, /onboarding_completed_at/);
  assert.match(onboarding, /saveOnboardingGoal\(\{ title, area: goalArea \}, requestOwner\)/);
  assert.match(onboarding, /eylo:onboarding-skipped:/);
});

test('onboarding goals use an authenticated canonical RPC with an owner-bound receipt', () => {
  const service = read('../src/services/onboarding-goals.js');
  const migration = read('../supabase/migrations/20261204170000_personalized_onboarding_goals.sql');
  const profile = read('../src/services/supabase-entities.js');
  assert.equal((service.match(/getUsableSession\(\{ required: true, validate: true, expectedUserId: expectedOwnerId \}\)/g) || []).length, 2);
  assert.match(service, /const confirmedSession = await getUsableSession/);
  assert.match(service, /confirmedSession\?\.user\?\.id !== expectedOwnerId/);
  assert.match(service, /Array\.isArray\(data\) && data\.length === 1/);
  assert.ok(service.indexOf('const confirmedSession') > service.indexOf("rpc('save_onboarding_life_goal'"));
  assert.ok(service.indexOf('const confirmedSession') < service.indexOf('return row;'));
  assert.match(service, /rpc\('save_onboarding_life_goal'/);
  assert.match(service, /p_expected_owner_id: expectedOwnerId/);
  const binding = read('../supabase/migrations/20261208110000_onboarding_goal_owner_binding.sql');
  assert.match(binding, /security invoker/i);
  assert.match(binding, /p_expected_owner_id is null or owner_id is distinct from p_expected_owner_id/i);
  assert.ok(binding.indexOf('owner_id is distinct from p_expected_owner_id') < binding.indexOf('insert into public.life_goals'));
  assert.match(binding, /drop function public\.save_onboarding_life_goal\(text, text\)/i);
  assert.match(binding, /grant execute on function public\.save_onboarding_life_goal\(uuid, text, text\) to authenticated/i);
  assert.match(service, /row\.user_id !== expectedOwnerId/);
  assert.match(migration, /create unique index if not exists life_goals_onboarding_identity_idx/i);
  assert.match(migration, /pg_advisory_xact_lock/);
  assert.match(migration, /auth\.uid\(\)/);
  assert.match(migration, /grant execute on function public\.save_onboarding_life_goal\(text, text\) to authenticated/i);
  assert.doesNotMatch(migration, /to service_role/i);
  assert.match(profile, /'onboarding_completed_at'/);
});

test('disposable PostgreSQL acceptance checks onboarding retry identity and owner', () => {
  const sql = read('../tests/integration/complete-products-postgres.sql');
  assert.match(sql, /onboarding goal retry returns the canonical goal/);
  assert.match(sql, /onboarding goal belongs to the authenticated owner/);
  assert.match(sql, /onboarding goal has one canonical stored row/);
});

test('concurrent onboarding fixture binds the expected owner to its authenticated actor', () => {
  const runner = read('../scripts/integration/test-local-postgres.py');
  const fixture = runner.split('def concurrent_onboarding_goal(_request):')[1]?.split('with ThreadPoolExecutor')[0] || '';
  const actor = fixture.match(/set local request\.jwt\.claim\.sub = '([^']+)'/);
  const expected = fixture.match(/save_onboarding_life_goal\('([^']+)'/);
  assert.ok(actor && expected, 'fixture must identify both authenticated and expected owner');
  assert.equal(expected[1], actor[1]);
});
