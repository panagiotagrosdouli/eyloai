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
