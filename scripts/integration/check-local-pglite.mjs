// Optional single-session SQL checks. Never connect to a server or accept a database URL.
// Install @electric-sql/pglite@0.6.3 in an isolated prefix and set NODE_PATH to its node_modules.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { evaluateBackendContract } from '../check-backend-contract-readiness.mjs';
import assert from 'node:assert/strict';

const json = process.argv.includes('--json');
const log = (...args) => { if (!json) console.log(...args); };
const requireLocal = createRequire(import.meta.url);
const { PGlite } = requireLocal('@electric-sql/pglite');
const { pgcrypto } = requireLocal('@electric-sql/pglite/contrib/pgcrypto');
const read = path => readFileSync(path, 'utf8');
const review = JSON.parse(execFileSync(process.execPath, ['scripts/review-migration-plan.mjs'], { encoding: 'utf8' }));
assert.equal(review.local_plan_verified, true);
assert.equal(review.remote_application_authorized, false);
const migrations = JSON.parse(read('supabase/migration-review-plan.json')).canonical_local_order;
const fixture = read('scripts/integration/test-local-postgres.py');
const bootstrap = fixture.match(/BOOTSTRAP = '''([\s\S]*?)'''/);
const storage = fixture.match(/sql\("(alter table storage.objects [^"]+)"\)/);
assert.ok(bootstrap && storage, 'Review changes to the PostgreSQL fixture before replaying.');
const suites = [
  'membership-peer-cascade', 'workspace-foreign-key-indexes', 'remaining-foreign-key-indexes', 'account-deletion-auth-privileges',
  'workspace', 'analytics', 'learning-time', 'timer-pauses', 'discovery-quota',
  'scholarly-provider-coordination', 'funding', 'eyra-conversations', 'eyra-memory',
  'eyra-run-ledger', 'research-records', 'planning-documents', 'complete-products',
  'billing-entitlements', 'api-token-events', 'research-catalog', 'account-deletion',
  'authorization-hardening', 'scheduled-workflows', 'shared-documents',
];

const db = new PGlite({ extensions: { pgcrypto } });
const apply = name => db.exec(read('supabase/migrations/' + name));

// The product fixture uses psql variables. Require every conditional block to run.
async function productChecks(sql) {
  const conditions = new Set();
  const statements = sql.replace(/^select (?:to_regprocedure|exists)[^;]*?\\gset$/gm, query => {
    conditions.add(query.slice(0, -5));
    return '';
  });
  const flags = {};
  for (const condition of conditions) Object.assign(flags, (await db.query(condition)).rows[0]);
  const blocks = [...statements.matchAll(/^\\if :(\w+)$/gm)];
  assert.equal(blocks.length, 3);
  assert.equal((statements.match(/^\\endif$/gm) || []).length, blocks.length);
  for (const [, flag] of blocks) assert.equal(flags[flag], true, flag);
  return statements.replace(/^\\(?:if :\w+|endif)$/gm, '');
}

const contract = async () => {
  const { rows } = await db.query(read('scripts/backend-contract-readiness.sql'));
  return evaluateBackendContract(rows[0].backend_contract_report);
};

// Rehearse from the local pre-contract schema, never from hosted user data.
async function rehearseUpgrade(pending) {
  const before = await contract();
  assert.equal(before.failures.length, 14);
  await db.exec('begin;');
  try {
    await db.exec(read('tests/integration/pre-contract-snapshots-postgres.sql'));
    for (const migration of pending) await apply(migration);
    assert.deepEqual(await contract(), { metadata_passed: true, failures: [], production_authorized: false });
    const author = 'd0000000-0000-4000-8000-000000000001';
    const manuscripts = await db.query(`select content, authorization_connection_id as connection
      from public.eylo_peer_submissions where user_id = $1 order by content`, [author]);
    assert.deepEqual(manuscripts.rows, [
      { content: 'Preserve active manuscript', connection: 'd0000000-0000-4000-8000-000000000003' },
      { content: 'Preserve detached manuscript', connection: null },
    ]);
    const counters = await db.query(`select manuscript_key, last_version from private.eylo_supervision_revision_counters
      where author_id = $1`, [author]);
    assert.deepEqual(counters.rows, [{ manuscript_key: 'active', last_version: 3 }]);
  } finally {
    await db.exec('rollback;');
  }
  assert.deepEqual(await contract(), before);
  log('PASS upgrade and rollback with active and detached manuscripts');
}

try {
  await db.exec(bootstrap[1]);
  const start = migrations.indexOf('20261130100000_atomic_workflows.sql');
  assert.ok(start > 0);
  for (const name of migrations.slice(0, start)) await apply(name);
  const pending = migrations.slice(start);
  await rehearseUpgrade(pending);
  for (const name of pending) {
    if (name === '20261214212000_auth_membership_peer_cascade.sql') {
      await db.exec('begin; alter table public.eylo_peer_submissions rename column authorization_connection_id to unexpected_fixture_key;');
      try {
        await assert.rejects(apply(name), /Unexpected membership or peer cascade schema/);
      } finally {
        await db.exec('rollback;');
      }
      await apply(name);
      log('PASS cascade schema drift rejection, retrying valid migration');
    }
    await apply(name);
  }
  const { rows } = await db.query(read('scripts/backend-contract-readiness.sql'));
  assert.deepEqual(evaluateBackendContract(rows[0].backend_contract_report), {
    metadata_passed: true, failures: [], production_authorized: false,
  });
  log('PASS local backend contract');
  log('Replayed migrations:', migrations.length);
  for (const suite of suites) {
    if (suite === 'account-deletion-auth-privileges') {
      await db.exec(storage[1]);
      await apply('20261128152000_auth_account_cascade_privileges.sql');
      await apply('20261128170000_auth_account_cascade_key_reads.sql');
    }
    let sql = read('tests/integration/' + suite + '-postgres.sql');
    if (suite === 'complete-products') sql = await productChecks(sql);
    // psql uses separate sessions. Release conflicting temporary test helpers.
    await db.exec('reset role; drop function if exists pg_temp.assert(boolean,text); drop function if exists pg_temp.check_learning(boolean,text);');
    // Keep creation and subsequent versioned updates in separate transactions.
    for (const part of sql.split(/^(?=do \$\$ declare (?:old_version|baseline|entry))/m)) {
      if (part.trim()) await db.exec(part);
    }
    log('PASS', suite);
  }
} finally {
  await db.close();
}

if (json) console.log(JSON.stringify({
  engine: 'PGlite', scope: 'isolated single-session SQL only', migrations,
  excluded_count: review.excluded_count, passed_suites: suites,
  backend_metadata: 'PASS', upgrade_and_rollback: 'PASS', schema_drift_rejection: 'PASS',
  auth_storage_http: 'NOT_RUN', concurrent_sessions: 'NOT_RUN',
  remote_history_verified: false, production_authorized: false,
}, null, 2));
