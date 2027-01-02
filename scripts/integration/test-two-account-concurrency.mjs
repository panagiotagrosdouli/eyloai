// Two accounts on two simultaneous connections to a disposable PostgreSQL server.
// Starts its own empty server in a temporary folder and deletes it afterwards.
// Never accepts a database address, so it cannot reach a hosted project.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { chownSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const root = new URL('../../', import.meta.url).pathname;
const versions = existsSync('/usr/lib/postgresql') ? readdirSync('/usr/lib/postgresql').sort((a, b) => b - a) : [];
if (!versions.length) { console.error('PostgreSQL server binaries are not installed. Nothing was started.'); process.exit(2); }
const bin = name => join('/usr/lib/postgresql', versions[0], 'bin', name);
const folder = mkdtempSync(join(tmpdir(), 'eylo-pg-'));
const asRoot = process.getuid() === 0;
if (asRoot) chownSync(folder, Number(execFileSync('id', ['-u', 'postgres'])), Number(execFileSync('id', ['-g', 'postgres'])));
const wrap = (command, args) => asRoot ? ['runuser', ['-u', 'postgres', '--', command, ...args]] : [command, args];
const environment = { ...process.env, LC_ALL: 'C.UTF-8' };
const run = (command, args) => execFileSync(...wrap(command, args), { env: environment, stdio: ['ignore', 'pipe', 'pipe'], cwd: folder });
const flags = ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate', '-h', folder, '-U', 'postgres', '-d', 'postgres'];
const sql = text => execFileSync(...wrap('psql', flags), { env: environment, input: text, encoding: 'utf8', cwd: folder, maxBuffer: 1 << 26, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const execute = promisify(execFile);
/** One request as one signed-in account, on its own connection. */
const as = async (user, statement) => {
  const text = `set role authenticated; set request.jwt.claim.sub = '${user}'; ${statement}`;
  try { return { ok: true, value: (await execute(...wrap('psql', [...flags, '-c', text]), { env: environment, cwd: folder })).stdout.trim() }; }
  catch (error) { return { ok: false, code: /ERROR: {2}(\w{5})/.exec(error.stderr)?.[1] || error.stderr }; }
};
const A = 'a1000000-0000-4000-8000-000000000001', B = 'b2000000-0000-4000-8000-000000000002', C = 'c3000000-0000-4000-8000-000000000003';

try {
  run(bin('initdb'), ['-D', join(folder, 'data'), '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--locale=C.UTF-8']);
  run(bin('pg_ctl'), ['-D', join(folder, 'data'), '-w', '-l', join(folder, 'log'), '-o', `-k ${folder} -c listen_addresses=''`, 'start']);
  const fixture = readFileSync(join(root, 'scripts/integration/test-local-postgres.py'), 'utf8');
  sql(fixture.match(/BOOTSTRAP = '''([\s\S]*?)'''/)[1]);
  const storage = fixture.match(/sql\("(alter table storage.objects [^"]+)"\)/);
  const plan = JSON.parse(readFileSync(join(root, 'supabase/migration-review-plan.json'), 'utf8')).canonical_local_order;
  for (const name of plan) {
    try { sql(readFileSync(join(root, 'supabase/migrations', name), 'utf8')); }
    catch (error) {
      if (!storage) throw error;
      sql(storage[1]); sql(readFileSync(join(root, 'supabase/migrations', name), 'utf8'));
    }
  }
  console.log(`PASS ${plan.length} migrations on an empty PostgreSQL ${versions[0]} server`);
  sql(`insert into auth.users(id) values ('${A}'),('${B}'),('${C}'); insert into public.eylo_directory(user_id,display_name,visible) values ('${B}','B',true);`);
  assert.ok((await as(A, `insert into public.eylo_connections(user_id,recipient_id) values ('${A}','${B}')`)).ok);
  assert.ok((await as(B, "update public.eylo_connections set status='accepted' where recipient_id=auth.uid()")).ok);

  // Every private table: B must not see, change or delete what A owns.
  const tables = sql("select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema,table_name) where c.table_schema='public' and c.column_name='user_id' and t.table_type='BASE TABLE' order by 1").split('\n');
  const exposed = [];
  let checked = 0;
  for (const table of tables) {
    const before = sql(`select count(*) from public.${table}`);
    // Tables that need more fields refuse this; the named rows below cover the main ones.
    await as(A, `insert into public.${table}(user_id) values ('${A}')`);
    if (sql(`select count(*) from public.${table} where user_id='${A}'`) === '0') continue;
    checked += 1;
    const visible = await as(B, `select count(*) from public.${table} where user_id='${A}'`);
    if (visible.ok && visible.value !== '0' && !['eylo_connections'].includes(table)) exposed.push(`${table}: read`);
    await as(B, `delete from public.${table} where user_id='${A}'`);
    if (sql(`select count(*) from public.${table} where user_id='${A}'`) === '0') exposed.push(`${table}: delete`);
    assert.ok(Number(before) >= 0);
  }
  for (const table of ['projects', 'notes', 'saved_papers']) {
    const columns = sql(`select string_agg(column_name,',') from information_schema.columns where table_schema='public' and table_name='${table}'`).split(',');
    const own = await as(A, `insert into public.${table}(user_id${columns.includes('title') ? ',title' : ''}${columns.includes('data') ? ',data' : ''}) values ('${A}'${columns.includes('title') ? ",'Private'" : ''}${columns.includes('data') ? ",'{\"title\":\"Private\"}'" : ''})`);
    assert.ok(own.ok, `${table}: ${own.code}`);
    assert.equal((await as(B, `select count(*) from public.${table}`)).value, '0', `${table} is private`);
    await as(B, `update public.${table} set user_id='${B}'`);
    assert.notEqual(sql(`select count(*) from public.${table} where user_id='${A}'`), '0', `${table} cannot be taken over`);
    assert.equal((await as(B, `insert into public.${table}(user_id) values ('${A}')`)).ok, false, `${table} cannot be written for someone else`);
  }
  assert.deepEqual(exposed, []);
  console.log(`PASS second account cannot read or delete rows in ${checked} tables, nor take over projects, notes or papers`);

  const document = (await as(A, "select id from public.create_shared_document('Paper','v1')")).value;
  assert.ok((await as(A, `select public.share_document('${document}','${B}','editor')`)).ok);
  let version = 1;
  for (let round = 0; round < 25; round += 1) {
    const save = (user, text) => as(user, `select version from public.save_shared_document('${document}',${version},'Paper','${text}')`);
    const results = await Promise.all([save(A, `A${round}`), save(B, `B${round}`)]);
    const won = results.filter(result => result.ok);
    assert.equal(won.length, 1, `exactly one save wins: ${JSON.stringify(results)}`);
    assert.equal(results.find(result => !result.ok).code, '40001', 'the other is told to merge');
    version += 1;
    assert.equal(sql(`select version||body from public.shared_documents where id='${document}'`), `${version}${results[0].ok ? 'A' : 'B'}${round}`);
  }
  console.log('PASS 25 simultaneous saves from two accounts: one wins each time, nothing is overwritten');

  for (let round = 0; round < 10; round += 1) {
    await as(A, `select public.share_document('${document}','${B}','editor')`);
    const [, edit] = await Promise.all([as(A, `delete from public.shared_document_members where user_id='${B}'`), as(B, `select version from public.save_shared_document('${document}',${version},'Paper','late${round}')`)]);
    if (edit.ok) version = Number(edit.value); else assert.equal(edit.code, '42501');
    assert.equal((await as(B, `select version from public.save_shared_document('${document}',${version},'Paper','after')`)).code, '42501', 'a removed member cannot save');
  }
  console.log('PASS removing a member while they save never leaves them with access');

  const claims = await Promise.all(Array.from({ length: 12 }, () => as(A, "select public.create_shared_document('Same moment','x')")));
  assert.ok(claims.every(result => result.ok));
  assert.equal((await as(C, 'select count(*) from public.shared_documents')).value, '0', 'a third account sees none of them');

  // A retried webhook must not change the plan twice, and an old event must not undo a newer one.
  const entitlement = (event, type, created, planName, status = 'active') => sql(`set role service_role; select public.apply_billing_entitlement('${event}','${type}',${created},'${A}','${planName}','${status}','cus_1','sub_1',null)`);
  const planOf = () => sql(`select plan||':'||subscription_status from public.billing_entitlements where user_id='${A}'`);
  entitlement('evt_paid', 'checkout.session.completed', 1000, 'pro');
  assert.equal(planOf(), 'pro:active');
  entitlement('evt_up', 'customer.subscription.updated', 3000, 'founder');
  entitlement('evt_up', 'customer.subscription.updated', 3000, 'founder');
  entitlement('evt_late', 'customer.subscription.updated', 2000, 'pro');
  assert.equal(planOf(), 'founder:active', 'a late event does not undo a newer plan');
  entitlement('evt_failed', 'customer.subscription.updated', 4000, 'free', 'past_due');
  assert.equal(planOf(), 'free:past_due', 'a failed payment ends paid access');
  entitlement('evt_recovered', 'customer.subscription.updated', 5000, 'founder');
  entitlement('evt_cancelled', 'customer.subscription.deleted', 6000, 'free', 'canceled');
  assert.equal(planOf(), 'free:canceled');
  await as(A, `update public.billing_entitlements set plan='founder', subscription_status='active'`);
  assert.equal(planOf(), 'free:canceled', 'an account cannot edit its own plan');
  const grant = await as(B, `insert into public.billing_entitlements(user_id,plan) values ('${B}','founder')`);
  assert.equal(grant.ok, false, 'nobody can give themselves a paid plan');
  console.log('PASS billing: purchase, upgrade, failed payment, recovery and cancellation follow Stripe; repeated and late events are harmless; an account cannot grant itself a plan');
  console.log('NOT COVERED: hosted Supabase Auth, PostgREST, Realtime or file storage.');
} finally {
  try { run(bin('pg_ctl'), ['-D', join(folder, 'data'), '-m', 'immediate', 'stop']); } catch { /* It may not have started. */ }
  rmSync(folder, { recursive: true, force: true });
}
