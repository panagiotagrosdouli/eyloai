import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspaceSync } from '../src/lib/workspace-sync.mjs';

test('workspace changes broadcast across tabs with owner and entity scope only', () => {
  const peers = new Set();
  class FakeBroadcastChannel {
    constructor() { this.listeners = new Set(); peers.add(this); }
    addEventListener(type, callback) { if (type === 'message') this.listeners.add(callback); }
    postMessage(data) {
      for (const peer of peers) {
        if (peer !== this) for (const listener of peer.listeners) listener({ data: structuredClone(data) });
      }
    }
    close() { peers.delete(this); }
  }
  const first = createWorkspaceSync({ windowLike: null, BroadcastChannelCtor: FakeBroadcastChannel });
  const second = createWorkspaceSync({ windowLike: null, BroadcastChannelCtor: FakeBroadcastChannel });
  const received = [];
  const stop = second.subscribe(change => received.push(change), 'account-a');
  try {
    assert.equal(first.publish({ ownerId: 'account-a', table: 'projects', operation: 'update' }), true);
    assert.equal(first.publish({ ownerId: 'account-b', table: 'notes', operation: 'delete' }), true);
    assert.equal(first.publish({ ownerId: 'account-a', table: 'projects', operation: 'update', title: 'private title' }), true);
    assert.equal(received.length, 2);
    assert.deepEqual(Object.keys(received[0]).sort(), ['eventId', 'operation', 'ownerId', 'sourceId', 'table', 'version']);
    assert.equal(received[0].table, 'projects');
    assert.equal(received[0].ownerId, 'account-a');
    assert.equal('title' in received[1], false);
  } finally {
    stop();
    first.close();
    second.close();
  }
});

test('malformed sync messages and unsupported operations are ignored', () => {
  const sync = createWorkspaceSync({ windowLike: null, BroadcastChannelCtor: null });
  const received = [];
  sync.subscribe(change => received.push(change));
  assert.equal(sync.publish({ ownerId: 'account-a', table: 'projects', operation: 'select' }), false);
  assert.equal(sync.publish({ ownerId: '', table: 'projects', operation: 'delete' }), false);
  assert.deepEqual(received, []);
  sync.close();
});
