import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const project = path.resolve(process.env.LOCAL_SUPABASE_PROJECT_DIR || '');
const runnerTemp = path.resolve(process.env.RUNNER_TEMP || '');
const baseUrl = process.env.LOCAL_SUPABASE_URL;
const secretKey = process.env.LOCAL_SUPABASE_SECRET_KEY;
if (!runnerTemp || !project.startsWith(`${runnerTemp}${path.sep}`) || !baseUrl || !secretKey) {
  throw new Error('Local upgrade verification requires the disposable loopback Supabase environment.');
}
const parsed = new URL(baseUrl);
if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname)) {
  throw new Error('Upgrade verification network access is restricted to local Supabase.');
}

const fixture = JSON.parse(await readFile(path.join(runnerTemp, 'eylo-migration-upgrade-fixture.json'), 'utf8'));
assert.match(fixture.userId, /^[0-9a-f-]{36}$/i);
assert.match(fixture.projectId, /^[0-9a-f-]{36}$/i);
assert.equal(fixture.title, 'Synthetic migration upgrade preservation check');
const admin = createClient(baseUrl, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
const account = await admin.auth.admin.getUserById(fixture.userId);
assert.equal(account.error, null);
const record = await admin.from('projects').select('id,user_id,data').eq('id', fixture.projectId).single();
assert.equal(record.error, null);
assert.equal(record.data.user_id, fixture.userId);
assert.equal(record.data.data?.title, fixture.title);
const removed = await admin.auth.admin.deleteUser(fixture.userId);
assert.equal(removed.error, null);
console.log('PASS: synthetic Auth user and owner project survived the migration upgrade and were removed from the disposable stack.');
