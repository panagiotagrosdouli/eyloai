import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesVerifiedSession, isRecoveryDestination } from '../src/lib/auth/sessionVerification.mjs';

test('a verification receipt cannot substitute a different session or initiating account', () => {
  const session = { user: { id: 'alice' } };
  assert.ok(matchesVerifiedSession(session, session.user, 'alice'));
  assert.ok(matchesVerifiedSession(session, session.user));
  assert.equal(matchesVerifiedSession(session, { id: 'bob' }), false);
  assert.equal(matchesVerifiedSession(session, session.user, 'bob'), false);
  for (const id of [null, '', ' ', ' alice', 42]) {
    assert.equal(matchesVerifiedSession({ user: { id } }, { id }), false);
  }
});

test('recovery targets only this installation and never accepts credentials or duplicate redirects', () => {
  const origin = 'https://example.test';
  for (const base of ['/', '/eyloai/']) {
    const url = origin + base + 'reset-password';
    assert.ok(isRecoveryDestination(url + '?from=%2Fprojects', origin, base));
    for (const invalid of ['broken', url + '/extra', url + '#token', url + '?from=a&from=b',
      url + '?access_token=secret', url.replace('example', 'foreign'), url.replace('example', 'user@example')]) {
      assert.equal(isRecoveryDestination(invalid, origin, base), false);
    }
  }
  assert.equal(isRecoveryDestination(origin + '/reset-password', origin, '/eyloai/'), false);
});

test('recovery return paths reject external, ambiguous and control-character redirects', () => {
  const origin = 'https://example.test';
  for (const base of ['/', '/eyloai/']) {
    const target = origin + base + 'reset-password';
    for (const from of ['https://foreign.test', '//foreign.test', '/\\foreign.test', '/\t/foreign.test', 'projects', '']) {
      assert.equal(isRecoveryDestination(target + '?from=' + encodeURIComponent(from), origin, base), false);
    }
    assert.ok(isRecoveryDestination(target + '?from=' + encodeURIComponent('/projects?tab=notes'), origin, base));
  }
});
