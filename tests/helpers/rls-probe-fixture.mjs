// Synthetic Auth/PostgREST transport for CLI tests; no real network or credentials.
import assert from 'node:assert/strict';
import { WORKSPACE_EXPORT_TABLES } from '../../src/lib/workspace-export.mjs';
const mode = process.argv[2];
const opened = new Map();
const closed = new Set();
let rowReads = 0;
process.on('exit', () => {
  if (mode !== 'logout-failure') assert.equal(closed.size, opened.size, 'all created sessions must be revoked');
  if (['mismatched-proof', 'anonymous-proof', 'redirect', 'malformed-json'].includes(mode)) assert.equal(rowReads, 0, 'unverified identities must never read private rows');
});
const ids = ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'];
globalThis.fetch = async (resource, options) => {
  const url = new URL(String(resource));
  assert.equal(url.origin, 'https://abcdefghijklmnopqrst.supabase.co');
  assert.equal(options.redirect, 'error');
  if (url.pathname === '/auth/v1/token') {
    const email = JSON.parse(options.body).email;
    if (mode === 'redirect') throw new Error('fixture-password should never be printed');
    if (mode === 'malformed-json') return new Response('fixture-password', { status: 200 });
    const index = email === 'fixture-a@example.invalid' ? 0 : 1;
    const token = 'fixture-token-' + index;
    const id = ids[mode === 'same-user' ? 0 : index];
    opened.set(token, { id, email });
    return Response.json({ access_token: token, user: { id } });
  }
  const token = options.headers.authorization?.replace('Bearer ', '');
  assert.ok(opened.has(token), 'request needs a fixture session');
  if (url.pathname === '/auth/v1/user') {
    const user = opened.get(token);
    return Response.json({ ...user, id: mode === 'mismatched-proof' ? ids[1] : user.id, is_anonymous: mode === 'anonymous-proof' });
  }
  if (url.pathname === '/auth/v1/logout') {
    assert.equal(url.searchParams.get('scope'), 'local');
    assert.equal(options.method, 'POST');
    if (mode === 'logout-failure') return new Response(null, { status: 500 });
    closed.add(token);
    return new Response(null, { status: 204 });
  }
  rowReads += 1;
  const table = url.pathname.split('/').at(-1);
  assert.ok(['profiles', ...WORKSPACE_EXPORT_TABLES].includes(table));
  assert.equal(options.method, undefined, 'RLS smoke must not mutate user rows');
  const caller = options.headers.authorization === 'Bearer fixture-token-0' ? ids[0] : ids[1];
  const [operator, requested] = url.searchParams.get('user_id').split('.');
  assert.ok(['eq', 'neq'].includes(operator));
  if (operator === 'neq') {
    assert.equal(requested, caller);
    if (mode === 'third-owner-leak' && table === 'notes') return Response.json([{ user_id: '00000000-0000-4000-8000-000000000003' }]);
    return Response.json([]);
  }
  if (mode === 'wrong-owner' && table === 'profiles' && requested === caller) return Response.json([{ user_id: ids[1] }]);
  if (mode === 'leak' && table === 'notes' && requested !== caller) return Response.json([{ user_id: requested }]);
  if (mode === 'one-sided' && table !== 'profiles' && caller === ids[1]) return Response.json([]);
  return Response.json(requested === caller ? [{ user_id: caller }] : []);
};
await import('../../scripts/verify-rls-two-accounts.mjs');
