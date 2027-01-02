import test from 'node:test';
import assert from 'node:assert/strict';
import { clearGuestHandoff, readGuestHandoff, saveGuestHandoff, writeGuestHandoff } from '../src/lib/guest-handoff.mjs';
import { followedTopics, isFollowing, recentFinds, topicLimit } from '../src/lib/followed-topics.mjs';

const storage = () => { const map = new Map(); return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key) }; };
const papers = [{ id: 'W1', title: 'One' }, { id: 'W2', title: 'Two', doi: '10.1/two' }];

test('picked papers survive sign-up for one day and nothing longer', () => {
  const local = storage();
  assert.equal(writeGuestHandoff(local, { query: 'sleep', papers: [] }), false);
  assert.equal(writeGuestHandoff(local, { query: ' sleep ', papers: [...papers, { title: 'No identifier' }] }, 1000), true);
  assert.deepEqual(readGuestHandoff(local, 2000), { query: 'sleep', papers });
  assert.equal(readGuestHandoff(local, 1000 + 86_400_000), null);
  assert.equal(readGuestHandoff(local, 2000), null, 'expired work is removed');
  writeGuestHandoff(local, { query: '', papers });
  clearGuestHandoff(local);
  assert.equal(readGuestHandoff(local), null);
});

test('a failed paper can be retried without a second project', async () => {
  let projects = 0, fail = true;
  const options = {
    work: { query: 'sleep', papers },
    createProject: async data => ({ ...data, id: `p${++projects}` }),
    savePaper: async paper => {
      if (paper.id === 'W1') throw Object.assign(new Error('linked'), { code: 'PAPER_PROJECT_CONFLICT' });
      if (fail) throw new Error('offline');
    },
  };
  const first = await saveGuestHandoff(options);
  assert.deepEqual([first.saved, first.elsewhere, first.failed.length, first.project.title], [0, 1, 1, 'sleep']);
  fail = false;
  const second = await saveGuestHandoff({ ...options, work: { query: 'sleep', papers: first.failed }, project: first.project });
  assert.deepEqual([second.saved, second.failed.length, projects], [1, 0, 1]);
});

test('followed topics, the free limit and recent finds', () => {
  const watchlists = [
    { id: 'a', query: 'Sleep  memory', type: 'topic', active: true },
    { id: 'b', query: 'Grants', type: 'funding program', active: true },
    { id: 'c', query: 'Old', type: 'topic', active: false },
  ];
  assert.deepEqual(followedTopics(watchlists).map(item => item.id), ['a']);
  assert.equal(isFollowing(watchlists, 'sleep memory'), true);
  assert.equal(isFollowing(watchlists, 'old'), false);
  assert.equal(topicLimit({ billing_configured: true, plan: 'free' }), 1);
  assert.equal(topicLimit({ billing_configured: true, plan: 'pro' }), Infinity);
  assert.equal(topicLimit({ billing_configured: false, plan: 'free' }), Infinity);
  const now = Date.parse('2027-01-10T00:00:00Z');
  const find = (id, patch) => ({ id, type: 'paper', title: id, watchlistId: 'a', detectedAt: '2027-01-09T00:00:00Z', ...patch });
  assert.deepEqual(recentFinds([
    find('older', { detectedAt: '2027-01-05T00:00:00Z' }), find('new', {}), find('dismissed', { dismissed: true }),
    find('stopped', { watchlistId: 'c' }), find('stale', { detectedAt: '2026-12-01T00:00:00Z' }), find('person', { type: 'researcher' }),
  ], watchlists, now).map(item => item.id), ['new', 'older']);
});
