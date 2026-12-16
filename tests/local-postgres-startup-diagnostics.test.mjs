import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/integration/print-local-auth-failure.mjs', import.meta.url));
test('disposable PostgreSQL diagnostics distinguish startup failures without leaking source text', () => {
  const input = [
    'LOCAL_POSTGRES_STARTUP_FAILURE: docker-start',
    'LOCAL_POSTGRES_STARTUP_FAILURE: postgres-readiness',
    'LOCAL_POSTGRES_STARTUP_FAILURE: image-pull-primary',
    'LOCAL_POSTGRES_STARTUP_FAILURE: image-pull-mirror',
    'LOCAL_POSTGRES_STARTUP_FAILURE: container-run',
    'LOCAL_POSTGRES_STARTUP_FAILURE: SECRET_UNRECOGNIZED',
    'docker: Error response from daemon: Head SECRET_URL: toomanyrequests: SECRET_LOGIN',
    'ERROR: 42501: SECRET_SQL',
    'ERROR: SECRET_PASSWORD',
  ].join('\n');
  const result = spawnSync(process.execPath, [script], { input, encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Local PostgreSQL startup stage: docker-start: 1/);
  assert.match(result.stdout, /Local PostgreSQL startup stage: postgres-readiness: 1/);
  assert.match(result.stdout, /Local PostgreSQL startup stage: image-pull-primary: 1/);
  assert.match(result.stdout, /Local PostgreSQL startup stage: image-pull-mirror: 1/);
  assert.match(result.stdout, /Local PostgreSQL startup stage: container-run: 1/);
  assert.match(result.stdout, /Docker registry throttling: 1/);
  assert.match(result.stdout, /SQLSTATE 42501: 1/);
  assert.match(result.stdout, /unclassified error context: 1/);
  assert.doesNotMatch(result.stdout + result.stderr, /SECRET_/);
});
