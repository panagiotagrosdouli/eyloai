import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  durableRunsEnabled, requestFingerprint, startAgentRun, reserveAgentAction,
  completeAgentAction, finalizeAgentRun, isAgentRunCancelled,
} from '../server/eyra-run-ledger.mjs';

const owner = '00000000-0000-4000-8000-000000000001';
const foreign = '00000000-0000-4000-8000-000000000002';
const requestId = '10000000-0000-4000-8000-000000000001';
const runId = '20000000-0000-4000-8000-000000000001';
const actionId = '30000000-0000-4000-8000-000000000001';
const identity = {
  user: { id: owner }, supabaseUrl: 'https://ledger-test.supabase.co',
  serverKey: 'sb_secret_test',
};
const savedFlag = process.env.EYRA_DURABLE_RUNS_ENABLED;
after(() => {
  if (savedFlag === undefined) delete process.env.EYRA_DURABLE_RUNS_ENABLED;
  else process.env.EYRA_DURABLE_RUNS_ENABLED = savedFlag;
});

function respond(rows, status = 200) {
  return new Response(JSON.stringify(rows), { status });
}

test('feature gate is disabled until explicitly enabled; fingerprint is stable', () => {
  delete process.env.EYRA_DURABLE_RUNS_ENABLED;
  assert.equal(durableRunsEnabled(), false);
  process.env.EYRA_DURABLE_RUNS_ENABLED = 'true';
  assert.equal(durableRunsEnabled(), true);
  assert.equal(requestFingerprint({ task: 'a' }), requestFingerprint({ task: 'a' }));
  assert.notEqual(requestFingerprint({ task: 'a' }), requestFingerprint({ task: 'b' }));
});

test('run identity is reserved once; duplicate, foreign and conflicting IDs never create a new run', async () => {
  const previousFetch = globalThis.fetch;
  const hash = requestFingerprint({ prompt: 'Create my project.' });
  let insertions = 0;
  let foreignOnConflict = false;
  let conflict = false;
  globalThis.fetch = async (url, options) => {
    const parsed = new URL(String(url));
    assert.equal(parsed.pathname, '/rest/v1/eyra_agent_runs');
    assert.equal(options.headers.apikey, 'sb_secret_test');
    assert.equal(options.headers.authorization, undefined, 'user bearer must not impersonate service credentials');
    if (options.method === 'POST') {
      insertions++;
      assert.equal(parsed.searchParams.get('on_conflict'), 'user_id,request_id');
      assert.equal(options.headers.prefer, 'resolution=ignore-duplicates,return=representation');
      const body = JSON.parse(options.body);
      assert.equal(body.user_id, owner);
      assert.equal(body.request_id, requestId);
      assert.equal(body.request_hash, hash);
      return respond(insertions === 1 ? [{ id: runId, user_id: owner, request_id: requestId, request_hash: hash, status: 'running' }] : []);
    }
    assert.equal(options.method, 'GET');
    assert.equal(parsed.searchParams.get('user_id'), 'eq.' + owner);
    assert.equal(parsed.searchParams.get('request_id'), 'eq.' + requestId);
    return respond([{
      id: runId, user_id: foreignOnConflict ? foreign : owner, request_id: requestId,
      request_hash: conflict ? requestFingerprint({ prompt: 'other' }) : hash,
      status: 'running',
    }]);
  };
  try {
    const first = await startAgentRun(identity, requestId, hash, 'Create my project.');
    assert.deepEqual(first, { id: runId, created: true, status: 'running' });
    const retry = await startAgentRun(identity, requestId, hash, 'Create my project.');
    assert.equal(retry.created, false);
    assert.equal(retry.conflict, false);
    conflict = true;
    const mismatched = await startAgentRun(identity, requestId, hash, 'Create my project.');
    assert.equal(mismatched.conflict, true);
    foreignOnConflict = true;
    await assert.rejects(() => startAgentRun(identity, requestId, hash, 'Create my project.'), /could not be verified/);
    assert.equal(insertions, 4, 'all replays attempt conflict-safe inserts, never overwrite');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('action is reserved only once before a side effect; uncertain result never authorizes replay', async () => {
  const previousFetch = globalThis.fetch;
  let actionInserts = 0;
  globalThis.fetch = async (url, options) => {
    const parsed = new URL(String(url));
    assert.equal(parsed.pathname, '/rest/v1/eyra_agent_actions');
    if (options.method === 'POST') {
      actionInserts++;
      assert.equal(parsed.searchParams.get('on_conflict'), 'run_id,call_id');
      assert.equal(JSON.parse(options.body).user_id, owner);
      return respond(actionInserts === 1 ? [{
        id: actionId, run_id: runId, user_id: owner,
        call_id: 'call_1', status: 'started', tool_name: 'project.create', arguments_hash: JSON.parse(options.body).arguments_hash,
      }] : []);
    }
    assert.equal(options.method, 'PATCH');
    assert.equal(parsed.searchParams.get('user_id'), 'eq.' + owner);
    assert.equal(parsed.searchParams.get('status'), 'eq.started');
    assert.equal(JSON.parse(options.body).status, 'needs_review');
    return respond([{ id: actionId, user_id: owner, status: 'needs_review' }]);
  };
  try {
    const hash = requestFingerprint({ args: '{}' });
    assert.deepEqual(await reserveAgentAction(identity, runId, 'call_1', 'project.create', hash),
      { reserved: true, id: actionId });
    await completeAgentAction(identity, actionId, 'needs_review', { reason: 'transport_lost' });
    assert.deepEqual(await reserveAgentAction(identity, runId, 'call_1', 'project.create', hash),
      { reserved: false });
    assert.equal(actionInserts, 2);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('successful completion must be confirmed with owner predicate and running-state CAS', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const parsed = new URL(String(url));
    assert.equal(parsed.pathname, '/rest/v1/eyra_agent_runs');
    assert.equal(options.method, 'PATCH');
    assert.equal(parsed.searchParams.get('id'), 'eq.' + runId);
    assert.equal(parsed.searchParams.get('user_id'), 'eq.' + owner);
    assert.equal(parsed.searchParams.get('status'), 'eq.running');
    const body = JSON.parse(options.body);
    assert.equal(body.status, 'completed');
    assert.equal(body.action_summary[0].record_id, 'project-1');
    assert.equal(body.response_text, 'Project created.');
    return respond([{ id: runId, user_id: owner, status: 'completed' }]);
  };
  try {
    await finalizeAgentRun(identity, runId, 'completed', 'Project created.', [{
      action_id: 'call_1', tool: 'project.create', status: 'succeeded',
      result: { id: 'project-1', secret: 'private-do-not-log' },
    }]);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('cancellation and malformed durable IDs fail closed', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const u = new URL(String(url));
    assert.equal(u.searchParams.get('user_id'), 'eq.' + owner);
    assert.equal(options.method, 'GET');
    return respond([{ id: runId, user_id: owner, status: 'cancelled' }]);
  };
  try {
    assert.equal(await isAgentRunCancelled(identity, runId), true);
    await assert.rejects(() => reserveAgentAction(identity, 'invalid', 'call', 'project.create', 'abc'),
      /Invalid agent action/);
    await assert.rejects(() => startAgentRun(identity, 'invalid', 'a'.repeat(64), 'test'),
      /Invalid durable run/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('ledger HTTP failures never become successful action reservations', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => respond({ error: 'not found' }, 404);
  try {
    await assert.rejects(() => reserveAgentAction(identity, runId, 'call_1',
      'project.create', requestFingerprint({ call: 1 })), /storage request failed/);
  } finally { globalThis.fetch = previousFetch; }
});

test('only a confirmed running state permits another agent tool action', async () => {
  const previousFetch = globalThis.fetch;
  try {
    for (const status of ['running', 'cancelled', 'needs_review', 'completed', 'failed', 'partial', 'unknown', null]) {
      globalThis.fetch = async () => respond([{ id: runId, user_id: owner, status }]);
      assert.equal(await isAgentRunCancelled(identity, runId), status !== 'running');
    }
    globalThis.fetch = async () => respond([]);
    await assert.rejects(() => isAgentRunCancelled(identity, runId), /state unavailable/);
  } finally { globalThis.fetch = previousFetch; }
});


test('new run reservation binds the returned fingerprint and running status', async t => {
  const hash = requestFingerprint({ prompt: 'test' });
  const row = { id: runId, user_id: owner, request_id: requestId, request_hash: hash, status: 'running' };
  const old = globalThis.fetch;
  t.after(() => { globalThis.fetch = old; });
  for (const bad of [null, { ...row, request_hash: 'b'.repeat(64) }, { ...row, status: 'completed' }, { ...row, id: [runId] }]) {
    globalThis.fetch = async () => respond([bad]);
    await assert.rejects(startAgentRun(identity, requestId, hash, 'test'), /ownership confirmation failed/);
  }
  globalThis.fetch = async () => respond([row]);
  assert.equal((await startAgentRun(identity, requestId, hash, 'test')).created, true);
});

test('action reservation binds exact tool name and argument fingerprint', async t => {
  const hash = requestFingerprint({ call: 1 });
  const row = { id: actionId, user_id: owner, run_id: runId, call_id: 'call_1', status: 'started', tool_name: 'project.create', arguments_hash: hash };
  const old = globalThis.fetch;
  t.after(() => { globalThis.fetch = old; });
  for (const bad of [null, { ...row, tool_name: 'tasks.create' }, { ...row, arguments_hash: 'b'.repeat(64) }, { ...row, id: [actionId] }]) {
    globalThis.fetch = async () => respond([bad]);
    assert.deepEqual(await reserveAgentAction(identity, runId, 'call_1', 'project.create', hash), { reserved: false });
  }
  globalThis.fetch = async (url) => {
    assert.match(new URL(url).searchParams.get('select'), /tool_name,arguments_hash/);
    return respond([row]);
  };
  assert.deepEqual(await reserveAgentAction(identity, runId, 'call_1', 'project.create', hash), { reserved: true, id: actionId });
});

test('malformed replay receipt and coerced input fingerprints fail closed', async t => {
  const hash = requestFingerprint({ prompt: 'test' });
  const old = globalThis.fetch;
  t.after(() => { globalThis.fetch = old; });
  for (const bad of [{ request_hash: null, status: 'running' }, { request_hash: hash, status: 'unknown' }]) {
    globalThis.fetch = async (_url, options) => respond(options.method === 'POST' ? [] : [{ id: runId, user_id: owner, request_id: requestId, ...bad }]);
    await assert.rejects(startAgentRun(identity, requestId, hash, 'test'), /could not be verified/);
  }
  globalThis.fetch = async () => { throw Error('unexpected network call'); };
  await assert.rejects(startAgentRun(identity, requestId, [hash], 'test'), /Invalid durable run identity/);
  await assert.rejects(reserveAgentAction(identity, [runId], 'call_1', 'project.create', hash), /Invalid agent action identity/);
  await assert.rejects(reserveAgentAction(identity, runId, 'call_1', 'project.create', [hash]), /Invalid agent action identity/);
});

test('completion and running-state receipts must confirm exact authenticated ownership', async t => {
  const prior = globalThis.fetch;
  t.after(() => { globalThis.fetch = prior; });
  for (const [run, status, invoke] of [
    [runId,'running',()=>isAgentRunCancelled(identity,runId)],
    [runId,'completed',()=>finalizeAgentRun(identity,runId,'completed','Done')],
    [actionId,'succeeded',()=>completeAgentAction(identity,actionId,'succeeded',{})],
  ]) {
    for (const bad of [null,{id:run,status},{id:run,user_id:foreign,status},{id:[run],user_id:owner,status}]) {
      globalThis.fetch=async (url,options)=>{
        const params=new URL(url).searchParams;
        assert.equal(params.get('user_id'),'eq.'+owner);
        assert.equal(params.get('select'),'id,user_id,status');
        return respond([bad]);
      };
      await assert.rejects(invoke,/state unavailable|completion could not be verified/);
    }
    globalThis.fetch=async()=>respond([{id:run,user_id:owner,status}]);
    await invoke();
  }
});
test('coercible durable run and action IDs never reach ledger storage', async t => {
  const prior=globalThis.fetch;
  t.after(()=>{globalThis.fetch=prior;});
  let calls=0;
  globalThis.fetch=async()=>{calls++;throw Error('unexpected network call');};
  await assert.rejects(()=>isAgentRunCancelled(identity,[runId]),/Invalid agent run identity/);
  await assert.rejects(()=>finalizeAgentRun(identity,[runId],'completed','Done'),/Invalid agent run terminal status/);
  await assert.rejects(()=>completeAgentAction(identity,[actionId],'succeeded',{}),/Invalid agent action completion/);
  assert.equal(calls,0);
});

test('privileged ledger transport rejects redirects without retrying a request', async t => {
  const old = globalThis.fetch;
  t.after(() => { globalThis.fetch = old; });
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push(options.method);
    assert.equal(new URL(String(url)).origin, 'https://ledger-test.supabase.co');
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    throw new TypeError('redirect rejected');
  };
  const hash = requestFingerprint({ fixture: true });
  await assert.rejects(() => startAgentRun(identity, requestId, hash, 'fixture'), /redirect rejected/);
  await assert.rejects(() => reserveAgentAction(identity, runId, 'call_1', 'project.create', hash), /redirect rejected/);
  await assert.rejects(() => isAgentRunCancelled(identity, runId), /redirect rejected/);
  await assert.rejects(() => completeAgentAction(identity, actionId, 'needs_review', {}), /redirect rejected/);
  await assert.rejects(() => finalizeAgentRun(identity, runId, 'needs_review', 'fixture'), /redirect rejected/);
  assert.deepEqual(calls, ['POST','POST','GET','PATCH','PATCH']);
});

test('case-equivalent UUID requests reserve exactly once and replay the canonical identity', async t => {
  const prior = globalThis.fetch;
  t.after(() => { globalThis.fetch = prior; });
  const canonical = '10abcdef-0000-4000-8000-012345abcdef';
  const hash = requestFingerprint({ prompt: 'fixture' });
  const row = { id: runId, user_id: owner, request_id: canonical, request_hash: hash, status: 'running' };
  const inserted = new Set();
  const observed = [];
  let readback = 0;
  globalThis.fetch = async (url, options) => {
    const params = new URL(String(url)).searchParams;
    if (options.method === 'POST') {
      const supplied = JSON.parse(options.body).request_id;
      observed.push(supplied);
      assert.equal(supplied.toLowerCase(), canonical);
      if (inserted.has(supplied.toLowerCase())) return respond([]);
      inserted.add(supplied.toLowerCase());
      return respond([row]);
    }
    const supplied = params.get('request_id');
    observed.push(supplied.slice(3));
    assert.equal(supplied.toLowerCase(), 'eq.' + canonical);
    assert.equal(params.get('user_id'), 'eq.' + owner);
    readback++;
    return respond([row]);
  };
  const first = await startAgentRun(identity, canonical.toUpperCase(), hash, 'fixture');
  assert.deepEqual(first, { id: runId, created: true, status: 'running' });
  const replay = await startAgentRun(identity, canonical, hash, 'fixture');
  assert.equal(replay.created, false);
  assert.equal(replay.conflict, false);
  assert.equal(replay.id, runId);
  assert.equal(inserted.size, 1);
  assert.equal(readback, 1);
  assert.ok(observed.every(value => value === canonical));
});
