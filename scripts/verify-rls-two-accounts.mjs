// Read-only owner-isolation smoke check. Run only with two explicitly authorized disposable accounts.
// Credentials must be provided through protected environment variables, never committed.
import { verifyStagingConfig } from './verify-staging-config.mjs';
import { PRIVATE_WORKSPACE_EXPORT_TABLES } from '../src/lib/workspace-export.mjs';
const suppliedUrl = process.env.EYLO_RLS_SUPABASE_URL;
const apiKey = process.env.EYLO_RLS_PUBLISHABLE_KEY;
const accounts = [
  { email: process.env.EYLO_RLS_TEST_A_EMAIL, password: process.env.EYLO_RLS_TEST_A_PASSWORD },
  { email: process.env.EYLO_RLS_TEST_B_EMAIL, password: process.env.EYLO_RLS_TEST_B_PASSWORD },
];

const target = verifyStagingConfig({ ...process.env, VITE_SUPABASE_URL: suppliedUrl, VITE_SUPABASE_ANON_KEY: apiKey });
if (!target.ok || !apiKey || accounts.some(({ email, password }) => !email?.trim() || !password) || accounts[0].email.trim().toLowerCase() === accounts[1].email.trim().toLowerCase()) {
  throw new Error('RLS verification blocked: intended project URL and two authorized disposable accounts are required.');
}

const intendedUrl = suppliedUrl;
const timeout = () => AbortSignal.timeout(10_000);
const sessions = [];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function exchange(path, options = {}) {
  try {
    return await fetch(intendedUrl + path, { ...options, redirect: 'error', signal: timeout() });
  } catch {
    // Network exceptions can include transport details; never relay them.
    throw new Error('RLS test transport failed.');
  }
}
async function request(path, options = {}) {
  const response = await exchange(path, options);
  if (!response.ok) throw new Error('RLS test request failed with HTTP ' + response.status);
  try { return await response.json(); }
  catch { throw new Error('RLS test received an invalid response.'); }
}

async function signIn({ email, password }) {
  const data = await request('/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (typeof data?.access_token !== 'string' || !data.access_token) throw new Error('Disposable test account sign-in failed.');
  const headers = { apikey: apiKey, authorization: 'Bearer ' + data.access_token };
  sessions.push(headers);
  const proof = await request('/auth/v1/user', { headers });
  if (!UUID.test(proof?.id || '') || proof.id !== data.user?.id || proof.is_anonymous !== false
      || typeof proof.email !== 'string' || proof.email.toLowerCase() !== email.trim().toLowerCase()) {
    throw new Error('Unexpected disposable identity from Auth.');
  }
  return { userId: proof.id, accessToken: data.access_token };
}

async function rows(identity, table, userId, operator = 'eq') {
  const query = new URLSearchParams({ select: 'user_id', user_id: `${operator}.${userId}`, limit: '1' });
  const data = await request(`/rest/v1/${table}?${query}`, {
    headers: { apikey: apiKey, authorization: `Bearer ${identity.accessToken}` },
  });
  if (!Array.isArray(data)) throw new Error('Unexpected database response.');
  if (data.some(row => !row || (operator === 'eq' ? row.user_id !== userId : row.user_id === userId))) throw new Error('RLS response returned an unexpected owner.');
  return data;
}

async function verify() {
  const a = await signIn(accounts[0]);
  const b = await signIn(accounts[1]);
  if (a.userId === b.userId) throw new Error('Two distinct disposable accounts are required.');
  // Collaboration permits deliberate sharing; its consent/role-specific tests
  // must run separately. Universal cross-owner denial applies to private tables.
  const tables = ['profiles', ...PRIVATE_WORKSPACE_EXPORT_TABLES];
  let checked = 0;
  let inconclusive = 0;
  for (const table of tables) {
    const [ownA, ownB, foreignA, foreignB, nonOwnerA, nonOwnerB] = await Promise.all([
      rows(a, table, a.userId), rows(b, table, b.userId),
      rows(a, table, b.userId), rows(b, table, a.userId),
      rows(a, table, a.userId, 'neq'), rows(b, table, b.userId, 'neq'),
    ]);
    if (foreignA.length || foreignB.length || nonOwnerA.length || nonOwnerB.length) throw new Error(`Cross-account data exposure detected in ${table}`);
    if (table === 'profiles' && (!ownA.length || !ownB.length)) {
      throw new Error('Both disposable accounts require their own profile rows to establish the isolation fixture.');
    }
    if (!ownA.length || !ownB.length) inconclusive += 1;
    else checked += 1;
    console.log(`${table}: cross-account reads denied; own-row fixture ${ownA.length && ownB.length ? 'present for both accounts' : 'incomplete'}`);
  }
  return { checked, inconclusive };
}

let verdict;
try {
  verdict = await verify();
} finally {
  // Revoke only sessions created by this invocation, even after a failed proof.
  let cleanupFailed = false;
  for (const headers of sessions) {
    try {
      const response = await exchange('/auth/v1/logout?scope=local', { method: 'POST', headers });
      if (!response.ok) cleanupFailed = true;
    } catch { cleanupFailed = true; }
  }
  if (cleanupFailed) throw new Error('RLS test session cleanup failed.');
}
console.log('Read-only RLS test finished: ' + verdict.checked + ' table(s) with owner-row evidence, ' + verdict.inconclusive + ' inconclusive empty table(s).');
if (verdict.inconclusive) process.exitCode = 2;
