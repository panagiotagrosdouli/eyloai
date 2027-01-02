import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const migrationPath = new URL('../supabase/migrations/20261202120000_eyra_explicit_memory.sql', import.meta.url);
const migration = readFileSync(migrationPath, 'utf8');
const ui = readFileSync(new URL('../src/components/eyra/EyraMemoryManager.jsx', import.meta.url), 'utf8');
const executor = readFileSync(new URL('../server/eyra-tool-executor.mjs', import.meta.url), 'utf8');
const plan = JSON.parse(readFileSync(new URL('../supabase/migration-review-plan.json', import.meta.url), 'utf8'));
const reconciliation = JSON.parse(readFileSync(new URL('../docs/release/supabase-reconciliation-2026-11-28.json', import.meta.url), 'utf8'));

test('long-term EYRA memory requires explicit consent and keeps owner and provenance boundaries', () => {
  assert.match(migration, /long_term_memory_enabled boolean not null default false/);
  assert.match(migration, /before insert on public\.eyra_memories[\s\S]*?require_eyra_memory_consent/);
  assert.match(migration, /auth\.uid\(\)\) = user_id/);
  assert.match(migration, /provenance text not null default 'user_asserted' check \(provenance = 'user_asserted'\)/);
  assert.match(migration, /m\.expires_at > now\(\)/);
  assert.match(migration, /p\.long_term_memory_enabled\)/);
  assert.match(migration, /to_tsvector\('english',[\s\S]*to_tsvector\('simple'/);
  assert.match(migration, /websearch_to_tsquery\('simple', p_query\)[\s\S]*websearch_to_tsquery\('english', p_query\)/);
  assert.match(migration, /verify_eyra_memory_account_deletion/);
  assert.match(migration, /grant execute on function public\.search_eyra_memory\(text, integer\) to authenticated/);
  assert.match(ui, /Entries are saved only when you write them here/);
  assert.match(ui, /Delete permanently/);
  assert.match(ui, /EYRA can use only entries you save here for personalization/);
  assert.match(ui, /Long-term memory disabled/);
  assert.match(executor, /user_asserted_not_verified_scientific_evidence/);
});

test('memory migration is pinned for local replay without implying hosted application', () => {
  const name = '20261202120000_eyra_explicit_memory.sql';
  const sha = createHash('sha256').update(readFileSync(migrationPath)).digest('hex');
  assert.ok(plan.canonical_local_order.includes(name));
  assert.equal(plan.files.find(file => file.name === name)?.sha256, sha);
  const pending = reconciliation.pending_local_migrations.find(file => file.name === name);
  assert.equal(pending?.sha256, sha);
  assert.equal(pending?.applied_to_observed_project, false);
  assert.equal(plan.remote_application_authorized, false);
});

test('disposable PostgreSQL integration exercises consent, isolation, revocation and deletion', () => {
  const sql = readFileSync(new URL('./integration/eyra-memory-postgres.sql', import.meta.url), 'utf8');
  const runner = readFileSync(new URL('../scripts/integration/test-local-postgres.py', import.meta.url), 'utf8');
  for (const behavior of ['before explicit consent', 'another account cannot read', 'revoked consent immediately disables retrieval', 'permanently delete']) {
    assert.ok(sql.includes(behavior), `Missing SQL assertion: ${behavior}`);
  }
  assert.ok(runner.includes('tests/integration/eyra-memory-postgres.sql'));
});

test('curated restoration replay does not claim coverage for post-snapshot EYRA memory tables', () => {
  const runner = readFileSync(new URL('../scripts/integration/test-local-postgres.py', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(runner, /if not bundle_replay:\s+sql\(\(ROOT \/ 'tests\/integration\/eyra-memory-postgres\.sql'\)\.read_text\(\)\)/);
  const excluded = runner.match(/restoration_excluded_tables = \{([^}]+)\}/)?.[1].match(/[a-z_]+/g).sort();
  // Exact list: tables newer than the restoration snapshot, and nothing else.
  assert.deepEqual(excluded, ['eylo_api_token_events', 'eyra_memories', 'eyra_memory_preferences',
    'shared_document_comments', 'shared_document_members', 'shared_document_versions', 'shared_documents']);
});

test('forward-only memory update migration requires consent without removing owner deletion', () => {
  const name = '20261203220000_eyra_memory_update_consent.sql';
  const sql = readFileSync(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8');
  assert.match(sql, /before update on public\.eyra_memories[\s\S]*?require_eyra_memory_consent/);
  assert.match(sql, /alter policy eyra_memories_owner_update[\s\S]*?p\.long_term_memory_enabled/);
  assert.doesNotMatch(sql, /drop policy|revoke delete/i);
  assert.ok(plan.canonical_local_order.includes(name));
  assert.equal(plan.files.find(file => file.name === name)?.sha256, createHash('sha256').update(sql).digest('hex'));
  assert.equal(plan.remote_application_authorized, false);
});
