import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspaceSync } from '../src/lib/workspace-sync.mjs';
import { readFileSync } from 'node:fs';

test('workspace changes broadcast only metadata and are scoped to the subscribed owner', () => {
  const peers = new Set();
  class FakeBroadcastChannel {
    constructor() { this.listeners = new Set(); peers.add(this); }
    addEventListener(type, callback) { if (type === 'message') this.listeners.add(callback); }
    postMessage(data) {
      this.lastPosted = structuredClone(data);
      for (const peer of peers) {
        if (peer !== this) for (const listener of peer.listeners) listener({ data: structuredClone(data) });
      }
    }
    close() { peers.delete(this); }
  }
  const browserWindow = { addEventListener() {}, removeEventListener() {} };
  const first = createWorkspaceSync({ windowLike: browserWindow, BroadcastChannelCtor: FakeBroadcastChannel });
  const second = createWorkspaceSync({ windowLike: browserWindow, BroadcastChannelCtor: FakeBroadcastChannel });
  const received = [];
  const stop = second.subscribe(change => received.push(change), 'account-a');
  try {
    assert.equal(first.publish({ ownerId: 'account-a', table: 'projects', operation: 'update' }), true);
    const repeated = [...peers].find(peer => peer.lastPosted)?.lastPosted;
    for (const listener of [...peers][1].listeners) listener({ data: structuredClone(repeated) });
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

test('invalid workspace events are ignored and storage fallback relays valid metadata', () => {
  const windows = [];
  const makeWindow = () => {
    const listeners = new Map();
    const values = new Map();
    const target = {
      addEventListener(type, callback) { listeners.set(type, callback); },
      removeEventListener(type) { listeners.delete(type); },
      localStorage: {
        setItem(key, value) {
          values.set(key, value);
          for (const peer of windows) if (peer !== target) peer.fire({ key, newValue: value });
        },
        removeItem(key) { values.delete(key); },
      },
      fire(event) { listeners.get('storage')?.(event); },
    };
    windows.push(target);
    return target;
  };
  const firstWindow = makeWindow();
  const secondWindow = makeWindow();
  const first = createWorkspaceSync({ windowLike: firstWindow, BroadcastChannelCtor: null });
  const second = createWorkspaceSync({ windowLike: secondWindow, BroadcastChannelCtor: null });
  const received = [];
  second.subscribe(change => received.push(change), 'account-a');
  assert.equal(first.publish({ ownerId: '', table: 'projects', operation: 'delete' }), false);
  assert.equal(first.publish({ ownerId: 'account-a', table: 'projects', operation: 'execute' }), false);
  assert.equal(first.publish({ ownerId: 'account-a', table: 'projects', operation: 'create' }), true);
  assert.equal(received.length, 1);
  assert.equal(received[0].table, 'projects');
  assert.equal(received[0].ownerId, 'account-a');
  first.close();
  second.close();
});

test('successful owner-scoped entity writes publish a metadata-only change event', () => {
  const entities = readFileSync(new URL('../src/services/supabase-entities.js', import.meta.url), 'utf8');
  const auth = readFileSync(new URL('../src/lib/AuthContext.jsx', import.meta.url), 'utf8');
  assert.match(entities, /workspaceSync\.publish\(\{ ownerId: user\.id, table, operation: 'create' \}\)/);
  assert.match(entities, /workspaceSync\.publish\(\{ ownerId: user\.id, table, operation: 'update' \}\)/);
  assert.match(entities, /workspaceSync\.publish\(\{ ownerId: user\.id, table, operation: 'delete' \}\)/);
  assert.match(auth, /eylo:workspace-updated/);
  assert.doesNotMatch(auth, /queryClientInstance\.invalidateQueries\(\)/);
});

test('existing workspace pages subscribe to table-specific refreshes and preserve dirty editors', () => {
  const subscriptions = {
    Calendar: 'calendar_events', Flashcards: 'study_flashcard_decks', Habits: 'life_tasks',
    Library: 'saved_papers', Life: 'life_tasks', LifeGoals: 'life_goals', Notes: 'notes',
    StudyPlanner: 'life_tasks', Projects: 'projects',
  };
  for (const [page, table] of Object.entries(subscriptions)) {
    const source = readFileSync(new URL(`../src/pages/${page}.jsx`, import.meta.url), 'utf8');
    assert.match(source, /useWorkspaceSyncRefresh\(user\?\.id/);
    assert.ok(source.includes(`'${table}'`), `${page} subscribes to its authenticated entity table`);
  }
  for (const page of ['Calendar', 'Flashcards', 'Life', 'LifeGoals', 'Notes', 'StudyPlanner']) {
    const source = readFileSync(new URL(`../src/pages/${page}.jsx`, import.meta.url), 'utf8');
    assert.match(source, /Your unsaved .* remains here/);
  }
});
