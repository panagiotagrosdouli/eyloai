import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/integration/export-local-supabase-env.mjs', import.meta.url));
const valid = 'API_URL=http://127.0.0.1:54321\nANON_KEY=synthetic-anon\nSERVICE_ROLE_KEY=synthetic-secret\nDB_URL=postgresql://test:test@localhost:54322/test\n';

function run(t, { evidence = true, output = valid, exit = 0, remote = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'eylo-env-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const envFile = join(dir, 'env');
  writeFileSync(envFile, 'EXISTING=unchanged\n');
  if (evidence) writeFileSync(join(dir, 'reviewed-migration-replay.json'), '{}');
  if (process.platform === 'win32') {
    writeFileSync(join(dir, 'supabase.cmd'), '@echo off\r\nset MOCK_OUTPUT=' + join(dir, 'output') + '\r\ntype \"%MOCK_OUTPUT%\"\r\necho private stderr sentinel 1>&2\r\nexit /b ' + exit + '\r\n');
  } else {
    writeFileSync(join(dir, 'supabase'), '#!/bin/sh\ncat "$MOCK_OUTPUT"\nprintf "private stderr sentinel" >&2\nexit '+exit+'\n', { mode: 0o700 });
  }
  writeFileSync(join(dir, 'output'), output);
  const env = { ...process.env, NODE_NO_WARNINGS: '1', PATH: dir + delimiter + process.env.PATH, MOCK_OUTPUT: join(dir, 'output'), LOCAL_SUPABASE_PROJECT_DIR: dir, GITHUB_ENV: envFile };
  for (const key of ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_PROJECT_REF', 'SUPABASE_DB_PASSWORD']) delete env[key];
  if (remote) env.SUPABASE_ACCESS_TOKEN = 'synthetic-remote';
  const result = spawnSync(process.execPath, [script], { env, encoding: 'utf8' });
  return { ...result, exported: readFileSync(envFile, 'utf8') };
}

test('missing replay evidence leaves the environment file unchanged', t => {
  const result = run(t, { evidence: false });
  assert.equal(result.status, 1);
  assert.equal(result.exported, 'EXISTING=unchanged\n');
  assert.equal(result.stderr, 'Local environment export failed (details withheld).\n');
});

test('local synthetic credentials are masked and exported without CLI stderr', t => {
  const result = run(t);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  for (const value of ['synthetic-anon', 'synthetic-secret', 'postgresql://test:test@localhost:54322/test']) {
    assert.ok(result.stdout.includes('::add-mask::'+value+'\n'));
    assert.ok(result.exported.includes(value));
  }
  assert.ok(!result.stdout.includes('private stderr sentinel'));
});

test('invalid endpoints, unsafe keys, remote credentials and CLI failures never export', t => {
  for (const options of [{ output: valid.replace('127.0.0.1', 'example.com') }, { output: valid.replace('localhost', 'example.com') }, { output: valid.replace('synthetic-secret', 'synthetic%secret') }, { remote: true }, { exit: 17 }]) {
    const result = run(t, options);
    assert.equal(result.status, 1);
    assert.equal(result.exported, 'EXISTING=unchanged\n');
    assert.equal(result.stdout, '');
    assert.equal(result.stderr, 'Local environment export failed (details withheld).\n');
  }
});
