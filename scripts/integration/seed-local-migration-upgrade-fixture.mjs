import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const project = path.resolve(process.env.LOCAL_SUPABASE_PROJECT_DIR || '');
const runnerTemp = path.resolve(process.env.RUNNER_TEMP || '');
const baseUrl = process.env.LOCAL_SUPABASE_URL;
const publishableKey = process.env.LOCAL_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.LOCAL_SUPABASE_SECRET_KEY;
if (!runnerTemp || !project.startsWith(`${runnerTemp}${path.sep}`) || !baseUrl || !publishableKey || !secretKey) {
  throw new Error('Local upgrade fixture requires the disposable loopback Supabase environment.');
}
const parsed = new URL(baseUrl);
if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname)) {
  throw new Error('Upgrade fixture network access is restricted to local Supabase.');
}

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(baseUrl, secretKey, options);
const email = `upgrade-${randomUUID()}@example.test`;
const password = `Upgrade-${randomUUID()}-Aa9!`;
const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (created.error) throw new Error('Could not create synthetic upgrade-test user in local Auth.');
const userId = created.data.user.id;
const user = createClient(baseUrl, publishableKey, options);
const login = await user.auth.signInWithPassword({ email, password });
if (login.error || login.data.user?.id !== userId) throw new Error('Synthetic local upgrade-test login failed.');
const title = 'Synthetic migration upgrade preservation check';
const projectResult = await user.from('projects').insert({
  user_id: userId,
  data: { title, goal: 'Ensure synthetic owner data survives a local migration upgrade.' },
}).select('id,user_id,data').single();
if (projectResult.error || projectResult.data.user_id !== userId || projectResult.data.data?.title !== title) {
  await admin.auth.admin.deleteUser(userId);
  throw new Error('Could not write an owner-scoped synthetic project at the migration baseline.');
}
await writeFile(path.join(runnerTemp, 'eylo-migration-upgrade-fixture.json'), JSON.stringify({
  userId,
  projectId: projectResult.data.id,
  title,
}, null, 2), { flag: 'wx', mode: 0o600 });
console.log('PASS: created one synthetic Auth user and owner-scoped project at the migration baseline.');
