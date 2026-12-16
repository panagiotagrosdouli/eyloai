import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readDirectoryState,
  recordRecentTool,
  recommendRelatedTools,
  toggleFavoriteTool,
  writeDirectoryState,
} from '../src/lib/product-directory-state.mjs';

const items = [
  { slug: 'search', category: 'Research' },
  { slug: 'review', category: 'Research' },
  { slug: 'data', category: 'Research' },
  { slug: 'notes', category: 'Workspace' },
];

function createStorage() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
}

test('directory favorites and recents persist per owner and discard unknown slugs', () => {
  const storage = createStorage();
  const saved = { favorites: ['review', 'unknown', 'review'], recent: ['data', 'search', 'data'] };
  assert.equal(writeDirectoryState('owner-a', saved, items, storage), true);
  assert.deepEqual(readDirectoryState('owner-a', items, storage), {
    favorites: ['review'], recent: ['data', 'search'],
  });
  assert.deepEqual(readDirectoryState('owner-b', items, storage), { favorites: [], recent: [] });
});

test('recently opened tools move to the front and favorites toggle without changing recents', () => {
  const state = { favorites: ['review'], recent: ['search', 'data'] };
  assert.deepEqual(recordRecentTool(state, 'data'), { favorites: ['review'], recent: ['data', 'search'] });
  assert.deepEqual(toggleFavoriteTool(state, 'review'), { favorites: [], recent: ['search', 'data'] });
  assert.deepEqual(toggleFavoriteTool(state, 'notes'), { favorites: ['review', 'notes'], recent: ['search', 'data'] });
});

test('related suggestions follow the most recent tool category and skip used tools', () => {
  const state = { favorites: ['search'], recent: ['search'] };
  assert.deepEqual(recommendRelatedTools(items, state), [items[1], items[2]]);
  assert.deepEqual(recommendRelatedTools(items, { favorites: [], recent: [] }), []);
});
