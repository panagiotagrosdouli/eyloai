import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('long-term memory is explicitly user authored, consent gated, bounded, and account isolated', () => {
  const migration = read('../supabase/migrations/20261130120000_eyra_explicit_memory.sql');
  const ui = read('../src/components/eyra/EyraMemoryManager.jsx');
  const tool = read('../server/eyra-tool-executor.mjs');
  assert.match(migration, /long_term_memory_enabled boolean not null default false/);
  assert.match(migration, /provenance text not null default 'user_asserted' check \(provenance = 'user_asserted'\)/);
  assert.match(migration, /create policy eyra_memories_owner_insert_with_consent/);
  assert.match(migration, /p\.user_id = \(select auth\.uid\(\)\) and p\.long_term_memory_enabled/);
  assert.match(migration, /m\.user_id = \(select auth\.uid\(\)\) and m\.expires_at > now\(\)/);
  assert.match(migration, /default \(now\(\) \+ interval '90 days'\)/);
  assert.match(migration, /verify_eyra_memory_account_deletion/);
  assert.match(migration, /grant delete on public\.eyra_memory_preferences, public\.eyra_memories to supabase_auth_admin/);
  assert.match(migration, /revoke all on public\.eyra_memory_preferences, public\.eyra_memories from public, anon, authenticated, service_role/);
  assert.match(ui, /set_eyra_memory_consent/);
  assert.match(ui, /\.eq\('user_id', owner\)/);
  assert.match(ui, /Delete permanently/);
  assert.match(tool, /user_asserted_not_verified_scientific_evidence/);
});

test('memory SQL integration covers consent revocation, deletion, and second-account isolation', () => {
  const integration = read('../tests/integration/eyra-memory-postgres.sql');
  assert.match(integration, /set_eyra_memory_consent\(true\)/);
  assert.match(integration, /set_eyra_memory_consent\(false\)/);
  assert.match(integration, /revoked memory consent immediately disables retrieval/);
  assert.match(integration, /second account cannot read the first account memory/);
  assert.match(integration, /owner can permanently delete memory/);
});
