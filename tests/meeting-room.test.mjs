import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import handler from '../api/meeting-room.js';

function responseRecorder() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { return this; },
  };
}

function setMeetingEnv({ livekit = true } = {}) {
  process.env.VITE_SUPABASE_URL = 'https://eylo-test.supabase.co';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'public-test-key';
  process.env.SUPABASE_SECRET_KEY = 'server-test-key';
  if (livekit) {
    process.env.LIVEKIT_URL = 'wss://media.example.test';
    process.env.LIVEKIT_API_KEY = 'test-api-key';
    process.env.LIVEKIT_API_SECRET = 'test-api-secret';
  } else {
    delete process.env.LIVEKIT_URL;
    delete process.env.LIVEKIT_API_KEY;
    delete process.env.LIVEKIT_API_SECRET;
  }
}

test('without a media server, only an authorized person receives the direct-call topic', async () => {
  setMeetingEnv({ livekit: false });
  const previous = globalThis.fetch;
  const meetingId = '123e4567-e89b-42d3-a456-426614174000';
  const owner = '123e4567-e89b-42d3-a456-426614174001';
  let user = owner;
  let data = {};
  globalThis.fetch = async (input, options = {}) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) return Response.json({ id: user, email: 'person@example.test' });
    if (url.includes('/rest/v1/meeting_participants')) return Response.json([]);
    if (options.method === 'PATCH') { data = JSON.parse(options.body).data; return new Response(null, { status: 204 }); }
    return Response.json([{ id: meetingId, user_id: owner, data }]);
  };
  const call = async action => {
    const response = responseRecorder();
    await handler({ method: 'POST', headers: { authorization: 'Bearer token' }, body: { action, meetingId } }, response);
    return response;
  };
  try {
    const first = await call('start');
    assert.equal(first.statusCode, 200);
    assert.equal(first.body.transport, 'peer');
    assert.match(first.body.token, /^eylo-meeting-[0-9a-f]{64}$/);
    assert.equal(data.native_status, 'live');
    assert.equal(data.status, 'in_progress');
    assert.equal((await call('join')).body.token, first.body.token);
    data = { ...data, livekit_started_at: '2027-01-01T00:00:00.000Z' };
    assert.notEqual((await call('join')).body.token, first.body.token, 'a new start uses a new topic');
    user = '123e4567-e89b-42d3-a456-426614174009';
    const stranger = await call('join');
    assert.equal(stranger.statusCode, 403);
    assert.equal(stranger.body.token, undefined);
    user = owner;
    assert.deepEqual((await call('end')).body, { ended: true });
    assert.equal(data.native_status, 'ended');
    assert.equal(data.status, 'completed', 'an ended call must leave the upcoming list');
  } finally { globalThis.fetch = previous; }
});

test('meeting API rejects unauthenticated users before reading meeting membership', async () => {
  setMeetingEnv();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('{}', { status: 401 });
  try {
    const response = responseRecorder();
    await handler({ method: 'POST', headers: { authorization: 'Bearer expired' }, body: { action: 'join', meetingId: '123e4567-e89b-12d3-a456-426614174000' } }, response);
    assert.equal(response.statusCode, 401);
    assert.match(response.body.error, /sign in/i);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a different authenticated account cannot join without accepted membership', async () => {
  setMeetingEnv();
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async input => {
    const url = String(input);
    calls.push(url);
    if (url.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: '123e4567-e89b-12d3-a456-426614174002', email: 'attacker@example.test', email_confirmed_at: '2026-01-01T00:00:00Z' }), { status: 200 });
    if (url.includes('/rest/v1/meetings?')) return new Response(JSON.stringify([{ id: '123e4567-e89b-12d3-a456-426614174000', user_id: '123e4567-e89b-12d3-a456-426614174003', data: { native_status: 'live' } }]), { status: 200 });
    if (url.includes('/rest/v1/meeting_participants?')) return new Response('[]', { status: 200 });
    throw new Error(`Unexpected request: ${url}`);
  };
  try {
    const response = responseRecorder();
    await handler({ method: 'POST', headers: { authorization: 'Bearer valid-test-token' }, body: { action: 'join', meetingId: '123e4567-e89b-12d3-a456-426614174000' } }, response);
    assert.equal(response.statusCode, 403);
    assert.match(response.body.error, /not an invited participant/i);
    assert.equal(calls.some(url => url.includes('/auth/v1/user')), true);
    assert.equal(calls.some(url => url.includes('/rest/v1/meeting_participants?')), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('invite acceptance uses compare-and-set so a stale token cannot accept a reissued invitation', async () => {
  setMeetingEnv();
  const originalFetch = globalThis.fetch;
  const token = 'A'.repeat(43);
  const owner = '123e4567-e89b-12d3-a456-426614174000';
  const meetingId = '123e4567-e89b-12d3-a456-426614174000';
  const invitationId = '123e4567-e89b-12d3-a456-426614174001';
  const calls = [];
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(String(input));
    calls.push({ url, options });
    if (url.pathname === '/auth/v1/user') {
      return new Response(JSON.stringify({
        id: '123e4567-e89b-12d3-a456-426614174002',
        email: 'researcher@example.test',
        email_confirmed_at: '2026-01-01T00:00:00Z',
      }), { status: 200 });
    }
    if (url.pathname === '/rest/v1/meetings') {
      return new Response(JSON.stringify([{ id: meetingId, user_id: owner, data: {} }]), { status: 200 });
    }
    if (url.pathname === '/rest/v1/meeting_participants' && options.method !== 'PATCH') {
      return new Response(JSON.stringify([{
        id: invitationId,
        invited_email: 'researcher@example.test',
        expires_at: new Date(Date.now() + 60_000).toISOString(),
      }]), { status: 200 });
    }
    if (url.pathname === '/rest/v1/meeting_participants' && options.method === 'PATCH') {
      // Simulate the host replacing or revoking the invitation after the
      // initial lookup; the conditional update therefore affects no row.
      return new Response('[]', { status: 200 });
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  try {
    const response = responseRecorder();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer valid-test-token' },
      body: { action: 'accept-invite', meetingId, inviteToken: token },
    }, response);
    assert.equal(response.statusCode, 409);
    assert.match(response.body.error, /changed while it was being accepted/i);
    const patch = calls.find(call => call.options.method === 'PATCH');
    assert.ok(patch, 'acceptance must use a conditional update');
    assert.equal(patch.url.searchParams.get('invite_token_hash'), `eq.${cryptoHash(token)}`);
    assert.equal(patch.url.searchParams.get('status'), 'eq.invited');
    assert.ok(patch.url.searchParams.get('expires_at')?.startsWith('gt.'));
    assert.match(patch.options.headers.Prefer, /return=representation/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

function cryptoHash(value) {
  return createHash('sha256').update(value).digest('hex');
}

test('host join derives its own room even when stored JSON names a different room', async () => {
  setMeetingEnv();
  const originalFetch = globalThis.fetch;
  const meetingId = '123e4567-e89b-12d3-a456-426614174000';
  const owner = '123e4567-e89b-12d3-a456-426614174003';
  const foreignRoom = 'eylo-' + 'a'.repeat(36);
  globalThis.fetch = async input => {
    const url = String(input);
    if (url.endsWith('/auth/v1/user')) return Response.json({ id: owner, email: 'host@example.test' });
    if (url.includes('/rest/v1/meetings?')) return Response.json([{ id: meetingId, user_id: owner, data: { native_status: 'live', livekit_room_name: foreignRoom } }]);
    throw Error('Unexpected request');
  };
  try {
    const response = responseRecorder();
    await handler({ method: 'POST', headers: { authorization: 'Bearer fixture' }, body: { action: 'join', meetingId } }, response);
    assert.equal(response.statusCode, 200);
    assert.notEqual(response.body.roomName, foreignRoom);
    const claims = JSON.parse(Buffer.from(response.body.token.split('.')[1], 'base64url').toString('utf8'));
    assert.equal(claims.video.room, response.body.roomName);
    assert.equal(claims.video.roomAdmin, true);
  } finally { globalThis.fetch = originalFetch; }
});

test('meeting access requires an exact owner-bound accepted membership receipt', async () => {
  setMeetingEnv();
  const originalFetch = globalThis.fetch;
  const meetingId = '123e4567-e89b-12d3-a456-426614174000';
  const owner = '123e4567-e89b-12d3-a456-426614174003';
  const user = '123e4567-e89b-12d3-a456-426614174002';
  const row = { id: '123e4567-e89b-12d3-a456-426614174001', meeting_id: meetingId, owner_user_id: owner, user_id: user, status: 'accepted' };
  try {
    for (const [receipt, status] of [
      [[row], 200], [[], 403], [[{ ...row, user_id: owner }], 403],
      [[{ ...row, meeting_id: owner }], 403], [[{ ...row, owner_user_id: user }], 403],
      [[{ ...row, status: 'invited' }], 403], [[{ id: row.id }], 403],
      [[row, row], 503], [{ ...row }, 503], [[null], 403],
    ]) {
      for (const action of ['info', 'join']) {
        const calls = [];
        globalThis.fetch = async (input, options) => {
          const url = new URL(String(input));
          calls.push(url.pathname);
          assert.equal(options.redirect, 'error');
          assert.equal(options.cache, 'no-store');
          if (url.pathname === '/auth/v1/user') return Response.json({ id: user, email: 'participant@example.test' });
          if (url.pathname === '/rest/v1/meetings') return Response.json([{ id: meetingId, user_id: owner, data: { native_status: 'live', title: 'Synthetic meeting' } }]);
          assert.equal(url.pathname, '/rest/v1/meeting_participants');
          assert.equal(url.searchParams.get('owner_user_id'), 'eq.' + owner);
          assert.equal(url.searchParams.get('limit'), '2');
          return Response.json(receipt);
        };
        const response = responseRecorder();
        await handler({ method: 'POST', headers: { authorization: 'Bearer fixture' }, body: { action, meetingId } }, response);
        assert.equal(response.statusCode, status);
        assert.equal(calls.length, 3);
        if (status !== 200) {
          assert.equal(response.body.token, undefined);
          assert.equal(response.body.title, undefined);
        } else if (action === 'join') {
          const claims = JSON.parse(Buffer.from(response.body.token.split('.')[1], 'base64url').toString('utf8'));
          assert.equal(claims.video.roomAdmin, false);
          assert.equal(response.body.role, 'participant');
        }
      }
    }
  } finally { globalThis.fetch = originalFetch; }
});
