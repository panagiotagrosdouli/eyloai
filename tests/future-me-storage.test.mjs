import test from 'node:test';
import assert from 'node:assert/strict';
import {
  futureMeLocalKey,
  loadFutureMeGoal,
  normalizeFutureMeGoal,
  removeFutureMeGoal,
  readLocalFutureMeGoal,
  saveFutureMeGoal,
  writeLocalFutureMeGoal,
} from '../src/lib/future-me-storage.mjs';

function repository() {
  const rows = [];
  return {
    rows,
    async filter() { return rows.slice(); },
    async create(value, ownerId) {
      const row = { ...value, id: 'goal-1', user_id: ownerId };
      rows.push(row);
      return row;
    },
    async update(id, value, ownerId) {
      const index = rows.findIndex(row => row.id === id);
      rows[index] = { ...rows[index], ...value, user_id: ownerId };
      return rows[index];
    },
    async delete(id) {
      const index = rows.findIndex(row => row.id === id);
      rows.splice(index, 1);
    },
  };
}

test('Future Me goal is normalized and saved once per owner', async () => {
  const repo = repository();
  const first = await saveFutureMeGoal(repo, 'user-a', { text: '  AI Researcher ', timeframe: '5 Years' });
  const second = await saveFutureMeGoal(repo, 'user-a', { text: 'Climate researcher', motivation: 'Impact' });

  assert.equal(first.id, 'goal-1');
  assert.equal(second.id, 'goal-1');
  assert.equal(repo.rows.length, 1);
  assert.equal(repo.rows[0].future_me_key, 'primary');
  assert.equal(repo.rows[0].text, 'Climate researcher');
  assert.equal(repo.rows[0].user_id, 'user-a');
});

test('Future Me storage never accepts an empty goal or missing owner', async () => {
  const repo = repository();
  await assert.rejects(() => saveFutureMeGoal(repo, '', { text: 'Goal' }), /signed-in account/);
  await assert.rejects(() => saveFutureMeGoal(repo, 'user-a', { text: '   ' }), /Choose or describe/);
  assert.equal(normalizeFutureMeGoal({ text: '' }), null);
});

test('local fallback is namespaced by the authenticated owner', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  };
  writeLocalFutureMeGoal(storage, 'user-a', { text: 'A' });
  writeLocalFutureMeGoal(storage, 'user-b', { text: 'B' });
  assert.equal(readLocalFutureMeGoal(storage, 'user-a').text, 'A');
  assert.equal(readLocalFutureMeGoal(storage, 'user-b').text, 'B');
  assert.notEqual(futureMeLocalKey('user-a'), futureMeLocalKey('user-b'));
});

test('removing a saved Future Me goal is owner-scoped', async () => {
  const repo = repository();
  await saveFutureMeGoal(repo, 'user-a', { text: 'A' });
  assert.equal(await removeFutureMeGoal(repo, 'user-a'), true);
  assert.equal(repo.rows.length, 0);
  assert.equal(await loadFutureMeGoal(repo, 'user-a'), null);
});
