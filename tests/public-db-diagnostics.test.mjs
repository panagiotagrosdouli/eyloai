import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const script = fileURLToPath(new URL('../scripts/integration/print-local-auth-failure.mjs', import.meta.url));
test('public database diagnostics emit only fixed metadata, never input payloads', () => {
  const input = [
    'ERROR: 23503: secret SQL password=very-secret',
    'error arbitrary PRIVATE PAYLOAD',
    'SQLSTATE 42501 error user@example.com',
    'error SQLSTATE ZZZZZ ::warning::injected workflow command',
    'ordinary confidential text',
  ].join('\n');
  const result = spawnSync(process.execPath, [script], { input, encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, 'Disposable Auth/PostgreSQL diagnostics (metadata only):\nSQLSTATE 23503: 1\nSQLSTATE 42501: 1\nunclassified error context: 2\n');
});
test('empty diagnostic input emits only a fixed message', () => {
  const result = spawnSync(process.execPath, [script], { input: '', encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, 'Disposable Auth/PostgreSQL diagnostics (metadata only):\nNo matching error context.\n');
});
test('database diagnostics retain only allowlisted migration and acceptance progress', () => {
  const input = [
    'APPLIED locally: 20261208110000_onboarding_goal_owner_binding.sql',
    'DATABASE_STAGE: habit-delete-owner-start',
    'DATABASE_STAGE: complete-products-runner-start',
    'DATABASE_STAGE: workspace-fk-index-check',
    'CONTEXT: PL/pgSQL function public.delete_life_habit_series(uuid) line 43 at SQL statement',
    'PASS: owner-scoped fixture for user-secret@example.com',
    'ERROR: 42501: private statement and credential',
  ].join('\n');
  const result = spawnSync(process.execPath, [script], { input, encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, 'Disposable Auth/PostgreSQL diagnostics (metadata only):\nMigrations applied before failure: 1; last: 20261208110000_onboarding_goal_owner_binding.sql\nCompleted database acceptance sections: 1\nLast database stage reached: workspace-fk-index-check\nKnown SQL function failure context: delete_life_habit_series line 43 at SQL statement\nSQLSTATE 42501: 1\n');
  assert.doesNotMatch(result.stdout, /user-secret|private statement|credential/);
});
