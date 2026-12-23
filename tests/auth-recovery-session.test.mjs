import test from 'node:test';
import assert from 'node:assert/strict';
import { hasRegistrationReceipt } from '../src/lib/auth/sessionContract.js';
import { isRecoveryLink, recoveryOptions, recoveryOwner } from '../src/lib/auth/recoverySession.mjs';
import { createClient } from '@supabase/supabase-js';

test('registration distinguishes email confirmation from malformed or cross-user sessions', () => {
  const user = { id: 'alice' };
  const session = { user, access_token: 'fixture' };
  assert.ok(hasRegistrationReceipt({ user, session: null }));
  assert.ok(hasRegistrationReceipt({ user, session }));
  for (const receipt of [null, {}, { user }, { user: {}, session: null },
    { user, session: { ...session, access_token: '  ' } },
    { user, session: { ...session, user: { id: 'bob' } } }]) {
    assert.equal(hasRegistrationReceipt(receipt), false);
  }
});

test('recovery requires a complete, unambiguous recovery fragment on the matching page', () => {
  const hash = '#type=recovery&access_token=fixture&refresh_token=fixture';
  const pathname = '/eyloai/reset-password';
  assert.ok(isRecoveryLink({ pathname, hash }, '/eyloai/'));
  assert.ok(isRecoveryLink({ pathname: '/reset-password', hash }, '/'));
  assert.equal(isRecoveryLink({ pathname, hash, search: '?type=signup' }, '/eyloai/'), false);
  assert.equal(isRecoveryLink({ pathname: '/login', hash }, '/'), false);
  for (const invalid of ['', '#type=recovery', hash + '&type=signup', hash + '&access_token=x',
    hash.replace('recovery', 'signup'), hash.replace('refresh_token=fixture', 'refresh_token=')]) {
    assert.equal(isRecoveryLink({ pathname, hash: invalid }, '/eyloai/'), false);
  }
});

test('memory-only recovery client cannot adopt an existing browser login', async () => {
  const options = recoveryOptions(() => { throw Error('unexpected network request'); });
  assert.equal(options.auth.persistSession, false);
  assert.equal(options.auth.autoRefreshToken, false);
  const client = createClient('https://auth-fixture.invalid', 'public-fixture', options);
  assert.equal(await recoveryOwner(client), null);
  assert.equal(await recoveryOwner(null), null);
  const data = { session: { user: { id: 'alice' }, access_token: 'fixture' } };
  const mock = error => ({ auth: { getSession: async () => ({ data, error }), getUser: async () => ({ data: { user: { id: 'alice' } }, error: null }) } });
  assert.equal(await recoveryOwner(mock(null)), 'alice');
  assert.equal(await recoveryOwner(mock(Error('rejected'))), null);
});

test('recovery owner must match the server-verified token identity', async () => {
  const session = { user: { id: 'alice' }, access_token: 'fixture' };
  const client = (user, error = null) => ({ auth: {
    getSession: async () => ({ data: { session }, error: null }),
    getUser: async token => { assert.equal(token, 'fixture'); return { data: { user }, error }; },
  } });
  assert.equal(await recoveryOwner(client({ id: 'alice' })), 'alice');
  assert.equal(await recoveryOwner(client({ id: 'bob' })), null);
  assert.equal(await recoveryOwner(client(null, Error('rejected'))), null);
});
