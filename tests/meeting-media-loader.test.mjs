import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadAuthorizedMeetingMedia } from '../src/lib/meeting-media-loader.mjs';

const fakeSdk = { Room: class Room {}, RoomEvent: { Connected: 'connected' }, Track: { Source: { Camera: 'camera' } } };

test('meeting media is loaded only after server authorization succeeds', async () => {
  const order = [];
  const result = await loadAuthorizedMeetingMedia({
    authorize: async () => { order.push('authorize'); return { role: 'participant' }; },
    loadSdk: async () => { order.push('sdk'); return fakeSdk; },
  });
  assert.deepEqual(order, ['authorize', 'sdk']);
  assert.equal(result.status, 'ready');
  assert.equal(result.authorization.role, 'participant');
  assert.equal(result.sdk, fakeSdk);
});

test('failed authorization never downloads the media SDK', async () => {
  let sdkLoads = 0;
  await assert.rejects(loadAuthorizedMeetingMedia({
    authorize: async () => { throw new Error('not authorized'); },
    loadSdk: async () => { sdkLoads += 1; return fakeSdk; },
  }), /not authorized/);
  assert.equal(sdkLoads, 0);
});

test('closing a meeting while authorization or SDK loading is pending prevents use of the result', async () => {
  let active = true;
  let sdkLoads = 0;
  const beforeSdk = await loadAuthorizedMeetingMedia({
    authorize: async () => { active = false; return { role: 'participant' }; },
    loadSdk: async () => { sdkLoads += 1; return fakeSdk; },
    isActive: () => active,
  });
  assert.deepEqual(beforeSdk, { status: 'cancelled' });
  assert.equal(sdkLoads, 0);

  active = true;
  let completedSdkLoads = 0;
  const duringSdk = await loadAuthorizedMeetingMedia({
    authorize: async () => ({ role: 'participant' }),
    loadSdk: async () => { completedSdkLoads += 1; active = false; return fakeSdk; },
    isActive: () => active,
  });
  assert.deepEqual(duringSdk, { status: 'cancelled' });
  assert.equal(completedSdkLoads, 1);
});

test('missing media SDK capabilities are reported as an actionable failure', async () => {
  await assert.rejects(loadAuthorizedMeetingMedia({
    authorize: async () => ({ role: 'participant' }),
    loadSdk: async () => ({}),
  }), /Meeting media support is unavailable/);
});

test('access is revalidated after lazy SDK loading before a room can be created', async () => {
  const order = [];
  const authorization = { userId: 'owner-a', access: { role: 'host' } };
  const result = await loadAuthorizedMeetingMedia({
    authorize: async () => { order.push('authorize'); return authorization; },
    loadSdk: async () => { order.push('sdk'); return fakeSdk; },
    verifyAccess: async received => {
      order.push('verify');
      assert.equal(received, authorization);
    },
  });
  assert.deepEqual(order, ['authorize', 'sdk', 'verify']);
  assert.equal(result.status, 'ready');
});

test('account changes during SDK loading block room authorization', async () => {
  const order = [];
  await assert.rejects(loadAuthorizedMeetingMedia({
    authorize: async () => ({ userId: 'owner-a' }),
    loadSdk: async () => { order.push('sdk'); return fakeSdk; },
    verifyAccess: async ({ userId }) => {
      order.push('verify');
      assert.equal(userId, 'owner-a');
      throw new Error('Your account changed.');
    },
  }), /account changed/i);
  assert.deepEqual(order, ['sdk', 'verify']);
});

test('an aborted setup does not download LiveKit', async () => {
  const controller = new AbortController();
  let sdkLoads = 0;
  const result = await loadAuthorizedMeetingMedia({
    authorize: async () => {
      controller.abort();
      return { userId: 'owner-a' };
    },
    signal: controller.signal,
    loadSdk: async () => { sdkLoads += 1; return fakeSdk; },
  });
  assert.deepEqual(result, { status: 'cancelled' });
  assert.equal(sdkLoads, 0);
});

test('meeting UI keeps LiveKit out of the eager module and retries locally', () => {
  const source = readFileSync(new URL('../src/components/meetings/MeetingRoom.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /from ['"]livekit-client['"]/);
  assert.match(source, /loadAuthorizedMeetingMedia/);
  assert.match(source, /Retry connection/);
  assert.doesNotMatch(source, /window\.location\.reload/);
  assert.match(source, /onAuthStateChange/);
  assert.match(source, /expectedUserId: userId/);
  assert.match(source, /controller\.abort\(\)/);
  assert.match(source, /catch \(cause\) \{\s*authSubscription\?\.unsubscribe\(\);\s*authSubscription = undefined;/);
});
