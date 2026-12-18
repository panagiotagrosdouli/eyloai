import test from 'node:test';
import assert from 'node:assert/strict';
import { insertQueueIntent, readQueueIntent, persistQueueTransition } from '../server/eyra-queue-storage.mjs';
import { runQueuedJob } from '../server/eyra-queue-worker.mjs';

const owner = '00000000-0000-4000-8000-000000000001';
const foreign = '00000000-0000-4000-8000-000000000002';
const requestId = '10000000-0000-4000-8000-000000000001';
const identity = { user: { id: owner }, serverKey: 'sb_secret_fixture', supabaseUrl: 'https://queue-fixture.invalid' };
const now = 1000000;

// Simulates REST compare-and-swap semantics, not PostgreSQL or real authorization.
function fixture(t) {
  const oldFetch = globalThis.fetch;
  const oldFlag = process.env.EYRA_QUEUE_STORAGE_ENABLED;
  process.env.EYRA_QUEUE_STORAGE_ENABLED = 'true';
  t.after(() => {
    globalThis.fetch = oldFetch;
    if (oldFlag === undefined) delete process.env.EYRA_QUEUE_STORAGE_ENABLED;
    else process.env.EYRA_QUEUE_STORAGE_ENABLED = oldFlag;
  });
  const rows = new Map();
  let clock = now, executions = 0, leases = 0, loseStatus = null;
  const reply = data => new Response(JSON.stringify(data));
  const key = (user, request) => user + ':' + request;
  globalThis.fetch = async (url, options) => {
    const u = new URL(url);
    assert.equal(u.origin, identity.supabaseUrl);
    assert.equal(u.pathname, '/rest/v1/eyra_queue_jobs');
    assert.equal(options.headers.apikey, identity.serverKey);
    if (options.method === 'POST') {
      assert.equal(u.searchParams.get('on_conflict'), 'user_id,request_id');
      const row = JSON.parse(options.body), k = key(row.user_id, row.request_id);
      if (rows.has(k)) return reply([]);
      rows.set(k, row);
      return reply([row]);
    }
    const user = u.searchParams.get('user_id'), request = u.searchParams.get('request_id');
    assert.ok(user?.startsWith('eq.') && request?.startsWith('eq.'));
    const k = key(user.slice(3), request.slice(3)), row = rows.get(k);
    if (options.method === 'GET') return reply(row ? [row] : []);
    assert.equal(options.method, 'PATCH');
    if (!row || u.searchParams.get('version') !== 'eq.' + row.version || u.searchParams.get('status') !== 'eq.' + row.status) return reply([]);
    const next = { ...row, ...JSON.parse(options.body) };
    rows.set(k, next);
    if (next.status === loseStatus) throw Error('simulated response lost after commit');
    return reply([next]);
  };
  const read = () => readQueueIntent(identity, requestId);
  const persist = (job, event, at) => persistQueueTransition(identity, job.requestId, event, at);
  const deps = {
    now: () => clock,
    newLeaseId: () => '20000000-0000-4000-8000-' + String(++leases).padStart(12, '0'),
    authorize: async () => true,
    read: (user, request) => readQueueIntent({ ...identity, user: { id: user } }, request),
    persist,
    executeAndRecord: async job => {
      executions++;
      return { ownerId: job.ownerId, requestId: job.requestId, version: job.version, leaseId: job.leaseId, recorded: true };
    },
  };
  async function approved() {
    const draft = await insertQueueIntent(identity, { requestId, tool: 'tasks.list', notBefore: now }, now);
    return persist(draft, { type: 'approve', ownerId: owner, expectedVersion: draft.version }, now);
  }
  return { deps, approved, read, count: () => executions, lose: status => { loseStatus = status; }, advance: value => { clock = value; } };
}

test('approved task completes across policy, storage and worker', async t => {
  const f = fixture(t), job = await f.approved();
  assert.equal((await runQueuedJob(job, f.deps)).status, 'completed');
  const saved = await f.read();
  assert.equal(saved.status, 'completed');
  assert.equal(saved.version, 3);
  assert.equal(saved.leaseId, null);
  assert.equal(f.count(), 1);
});
test('two competing workers dispatch at most once in simulated CAS', async t => {
  const f = fixture(t), job = await f.approved();
  const outcomes = await Promise.all([runQueuedJob(job, f.deps), runQueuedJob(job, f.deps)]);
  assert.deepEqual(outcomes.map(x => x.status).sort(), ['claim_unconfirmed', 'completed']);
  assert.equal(f.count(), 1);
});
test('lost claim receipt never dispatches, including a repeated candidate', async t => {
  const f = fixture(t), job = await f.approved();
  f.lose('running');
  for (let i = 0; i < 2; i++) assert.equal((await runQueuedJob(job, f.deps)).status, 'claim_unconfirmed');
  assert.equal((await f.read()).status, 'running');
  assert.equal(f.count(), 0);
});
test('lost completion receipt remains unconfirmed and is not replayed', async t => {
  const f = fixture(t), job = await f.approved();
  f.lose('completed');
  assert.equal((await runQueuedJob(job, f.deps)).status, 'needs_review_unconfirmed');
  assert.equal((await f.read()).status, 'completed');
  assert.equal((await runQueuedJob(job, f.deps)).status, 'claim_unconfirmed');
  assert.equal(f.count(), 1);
});
test('foreign owner cannot read or transition another owner job', async t => {
  const f = fixture(t), job = await f.approved();
  const other = { ...identity, user: { id: foreign } };
  assert.equal(await readQueueIntent(other, requestId), null);
  await assert.rejects(() => persistQueueTransition(other, requestId, { type: 'cancel', ownerId: foreign, expectedVersion: job.version }, now), /QUEUE_NOT_FOUND/);
  assert.equal((await f.read()).status, 'queued');
  assert.equal(f.count(), 0);
});
test('cancellation between claim and dispatch leaves job for review', async t => {
  const f = fixture(t), job = await f.approved();
  f.deps.authorize = async (active, phase) => {
    if (phase === 'execute') await f.deps.persist(active, { type: 'cancel', ownerId: owner, expectedVersion: active.version }, now);
    return true;
  };
  assert.equal((await runQueuedJob(job, f.deps)).status, 'needs_review_unconfirmed');
  assert.equal((await f.read()).status, 'needs_review');
  assert.equal(f.count(), 0);
});
test('authorization outage before claim leaves the approved job untouched', async t => {
  const f = fixture(t), job = await f.approved();
  f.deps.authorize = async () => { throw Error('authorization unavailable'); };
  assert.equal((await runQueuedJob(job, f.deps)).status, 'authorization_unconfirmed');
  assert.deepEqual(await f.read(), job);
  assert.equal(f.count(), 0);
});
test('clock and lease provider failures never claim or dispatch', async t => {
  const f = fixture(t), job = await f.approved();
  f.deps.now = () => { throw Error('clock unavailable'); };
  assert.equal((await runQueuedJob(job, f.deps)).status, 'invalid_clock');
  let calls = 0;
  f.deps.now = () => { if (++calls === 2) throw Error('clock unavailable'); return now; };
  assert.equal((await runQueuedJob(job, f.deps)).status, 'invalid_clock');
  f.deps.now = () => now;
  f.deps.newLeaseId = () => { throw Error('lease unavailable'); };
  assert.equal((await runQueuedJob(job, f.deps)).status, 'invalid_lease');
  assert.deepEqual(await f.read(), job);
  assert.equal(f.count(), 0);
});
test('worker snapshots approved policy fields before asynchronous authorization', async t => {
  const f = fixture(t), job = await f.approved();
  const candidate = { ...job, privateMetadata: 'not part of the queue contract' };
  f.deps.authorize = async (active, phase) => {
    assert.equal(active.ownerId, owner);
    assert.equal(active.tool, 'tasks.list');
    assert.equal(Object.hasOwn(active, 'privateMetadata'), false);
    if (phase === 'claim') {
      candidate.ownerId = foreign;
      candidate.tool = 'project.create';
      candidate.requestId = '30000000-0000-4000-8000-000000000001';
    }
    return true;
  };
  const execute = f.deps.executeAndRecord;
  f.deps.executeAndRecord = async active => {
    assert.equal(active.ownerId, owner);
    assert.equal(active.requestId, requestId);
    assert.equal(active.tool, 'tasks.list');
    assert.equal(Object.hasOwn(active, 'privateMetadata'), false);
    return execute(active);
  };
  assert.equal((await runQueuedJob(candidate, f.deps)).status, 'completed');
  assert.equal((await f.read()).status, 'completed');
  assert.equal(f.count(), 1);
});
