// Optional single-session SQL checks. Never connect to a server or accept a database URL.
// Install @electric-sql/pglite@0.6.3 in an isolated prefix and set NODE_PATH to its node_modules.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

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
  'workspace-foreign-key-indexes', 'remaining-foreign-key-indexes', 'account-deletion-auth-privileges',
  'workspace', 'analytics', 'learning-time', 'timer-pauses', 'discovery-quota',
  'scholarly-provider-coordination', 'funding', 'eyra-conversations', 'eyra-memory',
  'eyra-run-ledger', 'research-records', 'planning-documents', 'complete-products',
  'billing-entitlements', 'api-token-events', 'research-catalog', 'account-deletion',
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

try {
  await db.exec(bootstrap[1]);
  for (const name of migrations) await apply(name);
  console.log('Replayed migrations:', migrations.length);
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
    console.log('PASS', suite);
  }
} finally {
  await db.close();
}
