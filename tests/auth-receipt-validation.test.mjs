import test from 'node:test';
import assert from 'node:assert/strict';
import { hasAuthenticatedSignIn, hasRegistrationReceipt } from '../src/lib/auth/sessionContract.js';

test('authentication receipts require a nonblank token and matching user identity', () => {
  const user = { id: 'alice' };
  const session = { user, access_token: 'fixture' };
  assert.equal(hasAuthenticatedSignIn({ user, session }), true);
  assert.equal(hasRegistrationReceipt({ user, session }), true);
  assert.equal(hasRegistrationReceipt({ user, session: null }), true);
  assert.equal(hasAuthenticatedSignIn({ user, session: null }), false);
  for (const data of [null, {}, { user }, { user: { id: ' ' }, session: null },
    { user, session: { ...session, access_token: ' ' } },
    { user, session: { ...session, access_token: 123 } },
    { user, session: { ...session, user: { id: 'bob' } } }]) {
    assert.equal(hasAuthenticatedSignIn(data), false);
    assert.equal(hasRegistrationReceipt(data), false);
  }
});
