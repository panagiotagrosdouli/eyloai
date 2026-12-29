/**
 * Save, reload, update, isolate and delete every workspace collection the app writes
 * (the tables behind src/services/supabase-entities.js) against a disposable local stack.
 * Reports every table before failing, so one broken product does not hide another.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const { LOCAL_SUPABASE_URL: url, LOCAL_SUPABASE_PUBLISHABLE_KEY: publishableKey, LOCAL_SUPABASE_SECRET_KEY: secretKey } = process.env;
if (!url || !publishableKey || !secretKey) throw new Error('Local Supabase environment is incomplete.');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname)) throw new Error('This test only runs against a loopback Supabase.');

const source = await readFile(new URL('../../src/services/supabase-entities.js', import.meta.url), 'utf8');
const block = source.slice(source.indexOf('const ENTITY_SCHEMAS'), source.indexOf('};', source.indexOf('const ENTITY_SCHEMAS')));
const entities = [...block.matchAll(/(\w+): \{ table: '([a-z_]+)' \}/g)].map(([, name, table]) => ({ name, table }));
assert.ok(entities.length >= 17, 'entity list could not be read from the app service');

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, secretKey, options);
async function account(label) {
  const email = `matrix-${label}-${randomUUID()}@example.test`;
  const password = `Local-only-${randomUUID()}`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(created.error);
  const client = createClient(url, publishableKey, options);
  assert.ifError((await client.auth.signInWithPassword({ email, password })).error);
  return { id: created.data.user.id, client };
}

const owner = await account('owner');
const other = await account('other');
const anonymous = createClient(url, publishableKey, options);
const failures = [];
// Values each table's own CHECK constraints accept.
const VALID = {
  life_tasks: { status: 'todo' },
  life_goals: { status: 'active' },
  calendar_events: { start_at: '2027-01-10T10:00:00Z', end_at: '2027-01-10T11:00:00Z', all_day: false, timezone: 'UTC' },
};
function payload(table, marker) {
  const now = new Date().toISOString();
  // Dataset rows hold file metadata only.
  if (table === 'research_datasets') return { fileName: `${marker}.csv`, byteLength: 10, rowCount: 1, columnCount: 1, addedAt: now };
  return { title: marker, name: marker, content: marker, date: now.slice(0, 10), ...VALID[table] };
}
const label = table => table === 'research_datasets' ? 'fileName' : 'title';
// Written by database triggers only: the account may read and clear it, never write it.
const SERVER_WRITTEN = new Set(['activity_events']);

for (const { table } of entities) {
  const id = randomUUID();
  const marker = `matrix ${table} ${id}`;
  const data = payload(table, marker);
  const key = label(table);
  const changed = { ...data, [key]: `updated ${marker}`.slice(0, 150) };
  const serverWritten = SERVER_WRITTEN.has(table);
  let step = 'create';
  try {
    const writer = serverWritten ? admin : owner.client;
    assert.ifError((await writer.from(table).insert({ id, user_id: owner.id, data })).error);
    step = 'reload';
    const read = () => owner.client.from(table).select('id,user_id,data').eq('id', id).maybeSingle();
    assert.equal((await read()).data?.data?.[key], data[key]);
    if (serverWritten) {
      step = 'client write is refused';
      assert.ok((await owner.client.from(table).insert({ id: randomUUID(), user_id: owner.id, data })).error);
      assert.equal((await owner.client.from(table).update({ data: changed }).eq('id', id).select('id')).data?.length || 0, 0);
    } else {
      step = 'update';
      assert.ifError((await owner.client.from(table).update({ data: changed }).eq('id', id)).error);
      assert.equal((await read()).data?.data?.[key], changed[key]);
    }
    step = 'other account';
    assert.equal((await other.client.from(table).select('id').eq('id', id)).data?.length || 0, 0);
    assert.equal((await other.client.from(table).update({ data }).eq('id', id).select('id')).data?.length || 0, 0);
    assert.equal((await other.client.from(table).delete().eq('id', id).select('id')).data?.length || 0, 0);
    assert.ok((await other.client.from(table).insert({ id: randomUUID(), user_id: owner.id, data })).error);
    assert.equal((await read()).data?.data?.[key], serverWritten ? data[key] : changed[key]);
    step = 'signed out';
    assert.equal((await anonymous.from(table).select('id').eq('id', id)).data?.length || 0, 0);
    step = 'delete';
    assert.ifError((await owner.client.from(table).delete().eq('id', id)).error);
    assert.equal((await read()).data, null);
    console.log(`MATRIX PASS ${table}`);
  } catch (error) {
    // Public CI logs: report only the error code or assertion kind, never database messages.
    const reason = String(error?.actual?.code || error?.code || 'ASSERTION').replace(/[^A-Za-z0-9_]/g, '').slice(0, 40);
    failures.push(table);
    console.log(`MATRIX FAIL ${table} at ${step}: ${reason}`);
  }
}

await Promise.all([owner, other].map(user => admin.auth.admin.deleteUser(user.id)));
console.log(`MATRIX TOTAL ${entities.length - failures.length} of ${entities.length}`);
if (failures.length) process.exitCode = 1;
