import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/eyra-runs.js';

const owner = '00000000-0000-4000-8000-000000000001';
const runId = '20000000-0000-4000-8000-000000000001';
const keys = ['VITE_SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY',
  'SUPABASE_SERVICE_ROLE_KEY','EYRA_DURABLE_RUNS_ENABLED'];
const previousEnv = Object.fromEntries(keys.map(key => [key, process.env[key]]));
Object.assign(process.env, {
  VITE_SUPABASE_URL: 'https://eyra-runs-test.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
  SUPABASE_SECRET_KEY: 'sb_secret_fixture',
  EYRA_DURABLE_RUNS_ENABLED: 'true',
});
after(() => {
  keys.forEach(key => {
    if (previousEnv[key] === undefined) delete process.env[key];
    else process.env[key] = previousEnv[key];
  });
});
function responseMock() {
  return {
    statusCode: 200, payload: null, headers: {},
    setHeader(key, value) { this.headers[key.toLowerCase()] = value; return this; },
    status(value) { this.statusCode = value; return this; },
    json(value) { this.payload = value; return this; },
  };
}
function reply(body, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

test('GET private run with owner predicate and private actions', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const u = new URL(String(url));
    if (u.pathname === '/auth/v1/user') {
      assert.equal(options.headers.authorization, 'Bearer valid-session');
      return reply({ id: owner });
    }
    assert.equal(options.headers.apikey, 'sb_secret_fixture');
    assert.equal(options.headers.authorization, undefined);
    assert.equal(u.searchParams.get('user_id'), 'eq.' + owner);
    if (u.pathname === '/rest/v1/eyra_agent_runs') {
      assert.equal(u.searchParams.get('id'), 'eq.' + runId);
      assert.match(u.searchParams.get('select'), /user_id/);
      return reply([{ id: runId, user_id: owner, status: 'completed', response_text: 'Done.' }]);
    }
    if (u.pathname === '/rest/v1/eyra_agent_actions') {
      assert.equal(u.searchParams.get('run_id'), 'eq.' + runId);
      assert.match(u.searchParams.get('select'), /user_id,run_id/);
      return reply([{ id: '30000000-0000-4000-8000-000000000001', user_id: owner, run_id: runId, call_id: 'one', status: 'succeeded' }]);
    }
    throw new Error('Unexpected path ' + u.pathname);
  };
  try {
    const res = responseMock();
    await handler({ method: 'GET', query: { id: runId },
      headers: { authorization: 'Bearer valid-session' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['cache-control'], 'private, no-store');
    assert.equal(res.payload.run.id, runId);
    assert.equal(res.payload.actions.length, 1);
  } finally { globalThis.fetch = previousFetch; }
});

test('cancellation is a running-state compare-and-swap with owner filter', async () => {
  const previousFetch = globalThis.fetch;
  let updated = 0;
  globalThis.fetch = async (url, options) => {
    const u = new URL(String(url));
    if (u.pathname === '/auth/v1/user') return reply({ id: owner });
    assert.equal(u.pathname, '/rest/v1/eyra_agent_runs');
    assert.equal(u.searchParams.get('user_id'), 'eq.' + owner);
    assert.equal(u.searchParams.get('status'), 'eq.running');
    assert.equal(options.method, 'PATCH');
    assert.equal(JSON.parse(options.body).status, 'cancelled');
    updated++;
    assert.match(u.searchParams.get('select'), /error_code/);
    return reply(updated === 1 ? [{ id: runId, user_id: owner, status: 'cancelled', error_code: 'CANCEL_REQUESTED' }] : []);
  };
  try {
    for (const [expectedStatus, expectedCode] of [[200, undefined],[409, 'RUN_NOT_CANCELLABLE']]) {
      const res = responseMock();
      await handler({ method: 'POST', body: { id: runId, action: 'cancel' },
        headers: { authorization: 'Bearer valid-session' } }, res);
      assert.equal(res.statusCode, expectedStatus);
      if (expectedCode) assert.equal(res.payload.code, expectedCode);
      else assert.equal(res.payload.cancellation, 'best_effort');
    }
  } finally { globalThis.fetch = previousFetch; }
});

test('DELETE refuses running records and restricts deletion to owner', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const u = new URL(String(url));
    if (u.pathname === '/auth/v1/user') return reply({ id: owner });
    assert.equal(options.method, 'DELETE');
    assert.equal(u.searchParams.get('status'), 'neq.running');
    assert.equal(u.searchParams.get('user_id'), 'eq.' + owner);
    return reply([]);
  };
  try {
    const res = responseMock();
    await handler({ method: 'DELETE', body: { id: runId },
      headers: { authorization: 'Bearer valid-session' } }, res);
    assert.equal(res.statusCode, 409);
    assert.equal(res.payload.code, 'RUN_NOT_DELETABLE');
  } finally { globalThis.fetch = previousFetch; }
});

test('malformed IDs, pagination and authentication fail before privileged DB operations', async () => {
  const previousFetch = globalThis.fetch;
  let authenticatedCalls = 0;
  globalThis.fetch = async (url) => {
    authenticatedCalls++;
    assert.equal(new URL(String(url)).pathname, '/auth/v1/user');
    return reply({ error: 'expired' }, 401);
  };
  try {
    for (const [request, status] of [
      [{ method: 'GET', query: { id: 'bad' }, headers: { authorization: 'Bearer valid-session' } }, 400],
      [{ method: 'GET', query: { limit: '100' }, headers: { authorization: 'Bearer valid-session' } }, 400],
      [{ method: 'POST', body: { id: runId, action: 'cancel' }, headers: {} }, 401],
      [{ method: 'GET', query: {}, headers: { authorization: 'Bearer expired-token' } }, 401],
    ]) {
      const res = responseMock();
      await handler(request, res);
      assert.equal(res.statusCode, status);
    }
    assert.equal(authenticatedCalls, 1);
  } finally { globalThis.fetch = previousFetch; }
});

test('feature disabled reports unavailable without making network calls', async () => {
  const previous = process.env.EYRA_DURABLE_RUNS_ENABLED;
  delete process.env.EYRA_DURABLE_RUNS_ENABLED;
  const previousFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error('Should not contact upstream'); };
  try {
    const res = responseMock();
    await handler({ method: 'GET', query: {}, headers: { authorization: 'Bearer token' } }, res);
    assert.equal(res.statusCode, 503);
    assert.equal(res.payload.code, 'AGENT_LEDGER_UNAVAILABLE');
  } finally {
    globalThis.fetch = previousFetch;
    if (previous === undefined) delete process.env.EYRA_DURABLE_RUNS_ENABLED;
    else process.env.EYRA_DURABLE_RUNS_ENABLED = previous;
  }
});

test('stale running agent run is marked for manual review without replaying tools', async () => {
  const previousFetch = globalThis.fetch;
  const staleTime = new Date(Date.now() - 40 * 60 * 1000).toISOString();
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    const u = new URL(String(url));
    calls.push({ method: options.method || 'GET', pathname: u.pathname });
    if (u.pathname === '/auth/v1/user') return reply({ id: owner });
    assert.equal(u.searchParams.get('user_id'), 'eq.' + owner);
    if (u.pathname === '/rest/v1/eyra_agent_runs') {
      if (options.method === 'GET') {
        assert.equal(u.searchParams.get('id'), 'eq.' + runId);
        return reply([{ id: runId, user_id: owner, status: 'running', updated_at: staleTime }]);
      }
      assert.equal(options.method, 'PATCH');
      assert.equal(u.searchParams.get('status'), 'eq.running');
      assert.equal(u.searchParams.get('updated_at'), 'eq.' + staleTime);
      assert.equal(JSON.parse(options.body).status, 'needs_review');
      return reply([{ id: runId, user_id: owner, status: 'needs_review', error_code: 'STALE_RUN_REQUIRES_MANUAL_REVIEW' }]);
    }
    if (u.pathname === '/rest/v1/eyra_agent_actions') {
      assert.equal(u.searchParams.get('run_id'), 'eq.' + runId);
      assert.equal(u.searchParams.get('status'), 'eq.started');
      if (options.method === 'GET') {
        assert.equal(u.searchParams.get('limit'), '1');
        return reply([]);
      }
      assert.equal(options.method, 'PATCH');
      const body = JSON.parse(options.body);
      assert.equal(body.status, 'needs_review');
      assert.equal(body.error_code, 'STALE_ACTION_OUTCOME_UNVERIFIED');
      assert.match(u.searchParams.get('select'), /error_code/);
      return reply([{ id: '30000000-0000-4000-8000-000000000001', user_id: owner, run_id: runId, status: 'needs_review', error_code: 'STALE_ACTION_OUTCOME_UNVERIFIED' }]);
    }
    throw new Error('Unexpected URL ' + u);
  };
  try {
    const res = responseMock();
    await handler({ method: 'POST', body: { id: runId, action: 'review_stale' },
      headers: { authorization: 'Bearer valid-session' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.status, 'needs_review');
    assert.equal(res.payload.recovery, 'manual_inspection_only');
    assert.deepEqual(calls.map(x => x.pathname), [
      '/auth/v1/user',
      '/rest/v1/eyra_agent_runs',
      '/rest/v1/eyra_agent_runs',
      '/rest/v1/eyra_agent_actions',
      '/rest/v1/eyra_agent_actions',
    ]);
    assert.ok(!calls.some(x => x.pathname.includes('/projects') || x.pathname.includes('/openai')));
  } finally { globalThis.fetch = previousFetch; }
});

test('fresh, terminal and missing agent runs cannot be marked stale', async () => {
  const previousFetch = globalThis.fetch;
  let item = { id: runId, user_id: owner, status: 'running', updated_at: new Date().toISOString() };
  let mutations = 0;
  globalThis.fetch = async (url, options = {}) => {
    const u = new URL(String(url));
    if (u.pathname === '/auth/v1/user') return reply({ id: owner });
    if (options.method === 'PATCH') mutations++;
    assert.equal(u.pathname, '/rest/v1/eyra_agent_runs');
    assert.equal(options.method, 'GET');
    return reply(item ? [item] : []);
  };
  try {
    const request = { method: 'POST', body: { id: runId, action: 'review_stale' },
      headers: { authorization: 'Bearer valid-session' } };
    for (const [row, status, code] of [
      [{ id: runId, user_id: owner, status: 'running', updated_at: new Date().toISOString() }, 409, 'RUN_NOT_STALE'],
      [{ id: runId, user_id: owner, status: 'completed', updated_at: new Date(Date.now() - 3600000).toISOString() }, 409, 'RUN_NOT_STALE'],
      [null, 404, 'RUN_NOT_FOUND'],
      [{ id: runId, user_id: owner, status: 'running', updated_at: 'not-a-timestamp' }, 409, 'RUN_NOT_STALE'],
    ]) {
      item = row;
      const res = responseMock();
      await handler(request, res);
      assert.equal(res.statusCode, status);
      assert.equal(res.payload.code, code);
    }
    assert.equal(mutations, 0);
  } finally { globalThis.fetch = previousFetch; }
});

test('stale recovery refuses changed run and never touches tool records', async () => {
  const previousFetch = globalThis.fetch;
  let actionUpdates = 0;
  globalThis.fetch = async (url, options = {}) => {
    const u = new URL(String(url));
    if (u.pathname === '/auth/v1/user') return reply({ id: owner });
    if (u.pathname === '/rest/v1/eyra_agent_runs') {
      if (options.method === 'GET') return reply([{
        id: runId, user_id: owner, status: 'running', updated_at: new Date(Date.now() - 3600000).toISOString(),
      }]);
      assert.equal(options.method, 'PATCH');
      return reply([]);
    }
    if (u.pathname === '/rest/v1/eyra_agent_actions') actionUpdates++;
    throw new Error('Unexpected URL');
  };
  try {
    const res = responseMock();
    await handler({ method: 'POST', body: { id: runId, action: 'review_stale' },
      headers: { authorization: 'Bearer valid-session' } }, res);
    assert.equal(res.statusCode, 409);
    assert.equal(res.payload.code, 'RUN_CHANGED');
    assert.equal(actionUpdates, 0);
  } finally { globalThis.fetch = previousFetch; }
});


test('agent history separates auth outages from invalid credentials before privileged reads or writes', async () => {
  const previousFetch = globalThis.fetch;
  try {
    for (const [upstreamStatus, expectedStatus, expectedCode] of [
      [401, 401, 'AUTHENTICATION_REQUIRED'], [403, 401, 'AUTHENTICATION_REQUIRED'],
      [429, 503, 'AUTH_UNAVAILABLE'], [500, 503, 'AUTH_UNAVAILABLE'], [503, 503, 'AUTH_UNAVAILABLE'],
      [200, 503, 'AUTH_UNAVAILABLE'],
    ]) {
      for (const method of ['GET', 'POST', 'DELETE']) {
        let calls = 0;
        globalThis.fetch = async (url, options) => {
          calls++;
          assert.equal(new URL(String(url)).pathname, '/auth/v1/user');
          assert.equal(options.headers.apikey, 'sb_publishable_fixture');
          return reply({ id: null, error: 'private upstream detail' }, upstreamStatus);
        };
        const res = responseMock();
        await handler({ method, query: {}, body: { id: runId, action: 'cancel' }, headers: { authorization: 'Bearer fixture' } }, res);
        assert.equal(res.statusCode, expectedStatus);
        assert.equal(res.payload.code, expectedCode);
        assert.equal(calls, 1);
        assert.doesNotMatch(JSON.stringify(res.payload), /private upstream detail/);
        assert.equal(res.headers['cache-control'], 'private, no-store');
      }
    }
  } finally { globalThis.fetch = previousFetch; }
});

test('cancellation and deletion reject mismatched or incomplete mutation receipts', async () => {
  const previousFetch = globalThis.fetch;
  try {
    for (const [method, rows] of [
      ['POST', [{ id: runId, user_id: owner, status: 'running' }]],
      ['POST', [{ id: runId }]],
      ['POST', [{ id: owner, user_id: owner, status: 'cancelled' }]],
      ['POST', [{ id: runId, user_id: runId, status: 'cancelled' }]],
      ['POST', [{ id: runId, status: 'cancelled' }]],
      ['POST', [{ id: runId, user_id: owner, status: 'cancelled' }]],
      ['POST', [{ id: runId, user_id: owner, status: 'cancelled', error_code: 'OTHER_FAILURE' }]],
      ['DELETE', [{ id: owner, user_id: owner, status: 'completed' }]],
      ['DELETE', [{ id: runId, user_id: runId, status: 'completed' }]],
      ['DELETE', [{ id: runId, user_id: owner, status: 'running' }]],
      ['DELETE', [{ id: runId, status: 'completed' }]],
      ['DELETE', [null]],
    ]) {
      globalThis.fetch = async url => new URL(String(url)).pathname === '/auth/v1/user' ? reply({ id: owner }) : reply(rows);
      const res = responseMock();
      await handler({ method, body: { id: runId, action: 'cancel' }, headers: { authorization: 'Bearer fixture' } }, res);
      assert.equal(res.statusCode, 503);
      assert.equal(res.payload.code, 'AGENT_LEDGER_UNAVAILABLE');
    }
  } finally { globalThis.fetch = previousFetch; }
});


test('stale reconciliation rejects corrupt receipts and remaining started actions', async () => {
  const previousFetch = globalThis.fetch;
  const actionId = '30000000-0000-4000-8000-000000000001';
  const good = { id: actionId, user_id: owner, run_id: runId, status: 'needs_review', error_code: 'STALE_ACTION_OUTCOME_UNVERIFIED' };
  try {
    for (const [receipts, pending, expectProbe] of [
      [[{ ...good, user_id: runId }], [], false],
      [[{ ...good, run_id: owner }], [], false],
      [[{ ...good, status: 'started' }], [], false],
      [[{ ...good, error_code: undefined }], [], false],
      [[{ ...good, error_code: 'OTHER_FAILURE' }], [], false],
      [[{ ...good, id: 'invalid' }], [], false],
      [[good, good], [], false],
      [[null], [], false],
      [[], [{ id: actionId }], true],
      [[good], [{ id: actionId }], true],
    ]) {
      let probes = 0;
      globalThis.fetch = async (url, options = {}) => {
        const u = new URL(String(url));
        if (u.pathname === '/auth/v1/user') return reply({ id: owner });
        assert.equal(u.searchParams.get('user_id'), 'eq.' + owner);
        if (u.pathname === '/rest/v1/eyra_agent_runs') {
          return reply(options.method === 'GET'
            ? [{ id: runId, user_id: owner, status: 'running', updated_at: new Date(Date.now() - 3600000).toISOString() }]
            : [{ id: runId, user_id: owner, status: 'needs_review', error_code: 'STALE_RUN_REQUIRES_MANUAL_REVIEW' }]);
        }
        assert.equal(u.pathname, '/rest/v1/eyra_agent_actions');
        assert.equal(u.searchParams.get('run_id'), 'eq.' + runId);
        assert.equal(u.searchParams.get('status'), 'eq.started');
        if (options.method === 'PATCH') return reply(receipts);
        assert.equal(options.method, 'GET');
        probes++;
        return reply(pending);
      };
      const res = responseMock();
      await handler({ method: 'POST', body: { id: runId, action: 'review_stale' },
        headers: { authorization: 'Bearer fixture' } }, res);
      assert.equal(res.statusCode, 503);
      assert.equal(res.payload.code, 'ACTION_REVIEW_INCOMPLETE');
      assert.equal(probes, expectProbe ? 1 : 0);
    }
  } finally { globalThis.fetch = previousFetch; }
});


test('partial stale reconciliation can be retried without rewriting the parent or replaying tools', async t => {
  const previous = globalThis.fetch;
  t.after(() => { globalThis.fetch = previous; });
  let actionAttempts = 0, parentWrites = 0;
  let parent = { id: runId, user_id: owner, status: 'running', updated_at: new Date(Date.now() - 3600000).toISOString() };
  globalThis.fetch = async (url, options = {}) => {
    const u = new URL(String(url));
    if (u.pathname === '/auth/v1/user') return reply({ id: owner });
    assert.equal(u.searchParams.get('user_id'), 'eq.' + owner);
    if (u.pathname === '/rest/v1/eyra_agent_runs') {
      if (options.method === 'GET') return reply([parent]);
      assert.equal(options.method, 'PATCH');
      parentWrites++;
      parent = { ...parent, ...JSON.parse(options.body) };
      return reply([parent]);
    }
    assert.equal(u.pathname, '/rest/v1/eyra_agent_actions');
    assert.equal(u.searchParams.get('run_id'), 'eq.' + runId);
    assert.equal(u.searchParams.get('status'), 'eq.started');
    if (options.method === 'PATCH') {
      actionAttempts++;
      return actionAttempts === 1 ? reply({}, 503) : reply([]);
    }
    assert.equal(options.method, 'GET');
    return reply([]);
  };
  const request = { method: 'POST', body: { id: runId, action: 'review_stale' }, headers: { authorization: 'Bearer fixture' } };
  const first = responseMock();
  await handler(request, first);
  assert.equal(first.statusCode, 503);
  assert.equal(first.payload.code, 'ACTION_REVIEW_INCOMPLETE');
  const second = responseMock();
  await handler(request, second);
  assert.equal(second.statusCode, 200);
  assert.equal(second.payload.recovery, 'manual_inspection_only');
  assert.equal(parentWrites, 1);
  assert.equal(actionAttempts, 2);
  parent.error_code = 'OTHER_FAILURE';
  const third = responseMock();
  await handler(request, third);
  assert.equal(third.statusCode, 409);
  assert.equal(actionAttempts, 2);
});

test('history rejects ambiguous or foreign run receipts before exposing data or fetching actions', async t => {
  const prior=globalThis.fetch;
  t.after(()=>{globalThis.fetch=prior;});
  const good={id:runId,user_id:owner,status:'completed',response_text:'private content'};
  for(const rows of [[null],[{...good,user_id:runId}],[{...good,user_id:undefined}],[{...good,id:owner}],[{...good,id:[runId]}],[good,good]]){
    let actionReads=0;
    globalThis.fetch=async url=>{
      const path=new URL(String(url)).pathname;
      if(path==='/auth/v1/user')return reply({id:owner});
      if(path==='/rest/v1/eyra_agent_runs')return reply(rows);
      actionReads++;return reply([]);
    };
    const res=responseMock();
    await handler({method:'GET',query:{id:runId},headers:{authorization:'Bearer fixture'}},res);
    assert.equal(res.statusCode,503);
    assert.equal(res.payload.code,'AGENT_LEDGER_UNAVAILABLE');
    assert.doesNotMatch(JSON.stringify(res.payload),/private content/);
    assert.equal(actionReads,0);
  }
});
test('history refuses foreign and duplicate actions and returns only projected public response fields',async t=>{
  const prior=globalThis.fetch;
  t.after(()=>{globalThis.fetch=prior;});
  const actionId='30000000-0000-4000-8000-000000000001';
  const good={id:actionId,user_id:owner,run_id:runId,status:'succeeded',call_id:'one',secret:'private metadata'};
  for(const actions of [[null],[{...good,user_id:runId}],[{...good,run_id:owner}],[{...good,id:undefined}],[good,good],Array(9).fill(good),[good]]){
    globalThis.fetch=async url=>{
      const path=new URL(String(url)).pathname;
      if(path==='/auth/v1/user')return reply({id:owner});
      if(path==='/rest/v1/eyra_agent_runs')return reply([{id:runId,user_id:owner,status:'completed',secret:'private metadata'}]);
      return reply(actions);
    };
    const res=responseMock();
    await handler({method:'GET',query:{id:runId},headers:{authorization:'Bearer fixture'}},res);
    if(actions.length===1&&actions[0]===good){
      assert.equal(res.statusCode,200);
      assert.deepEqual(res.payload.run,{id:runId,status:'completed'});
      assert.deepEqual(res.payload.actions,[{id:actionId,call_id:'one',status:'succeeded'}]);
    }else{
      assert.equal(res.statusCode,503);
      assert.equal(res.payload.code,'AGENT_LEDGER_UNAVAILABLE');
    }
    assert.doesNotMatch(JSON.stringify(res.payload),/private metadata/);
  }
});

test('stale review refuses foreign parent reads and unverified transition receipts before touching actions', async t => {
  const prior = globalThis.fetch;
  t.after(() => { globalThis.fetch = prior; });
  const running = { id: runId, user_id: owner, status: 'running', updated_at: new Date(Date.now() - 3600000).toISOString() };
  const reviewed = { id: runId, user_id: owner, status: 'needs_review', error_code: 'STALE_RUN_REQUIRES_MANUAL_REVIEW' };
  for (const [parent, transition, expectedWrites] of [
    [{ ...running, user_id: runId }, reviewed, 0],
    [{ ...running, user_id: undefined }, reviewed, 0],
    [running, { ...reviewed, user_id: runId }, 1],
    [running, { ...reviewed, error_code: 'OTHER_FAILURE' }, 1],
    [running, { ...reviewed, error_code: undefined }, 1],
  ]) {
    let writes = 0, actions = 0;
    globalThis.fetch = async (url, options) => {
      const u = new URL(String(url));
      if (u.pathname === '/auth/v1/user') return reply({ id: owner });
      if (u.pathname === '/rest/v1/eyra_agent_runs') {
        assert.match(u.searchParams.get('select'), /user_id/);
        if (options.method === 'GET') return reply([parent]);
        writes++;
        return reply([transition]);
      }
      actions++;
      return reply([]);
    };
    const res = responseMock();
    await handler({ method: 'POST', body: { id: runId, action: 'review_stale' }, headers: { authorization: 'Bearer fixture' } }, res);
    assert.equal(res.statusCode, 503);
    assert.equal(res.payload.code, 'AGENT_LEDGER_UNAVAILABLE');
    assert.equal(writes, expectedWrites);
    assert.equal(actions, 0);
  }
});

test('deletion reports success only for an exact terminal owner receipt', async t => {
  const prior = globalThis.fetch;
  t.after(() => { globalThis.fetch = prior; });
  globalThis.fetch = async (url, options) => {
    const u = new URL(String(url));
    if (u.pathname === '/auth/v1/user') return reply({ id: owner });
    assert.equal(options.method, 'DELETE');
    assert.equal(u.searchParams.get('select'), 'id,user_id,status');
    return reply([{ id: runId, user_id: owner, status: 'cancelled' }]);
  };
  const res = responseMock();
  await handler({ method: 'DELETE', body: { id: runId }, headers: { authorization: 'Bearer fixture' } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.payload, { run_id: runId, deleted: true });
});

test('credential-bearing run requests reject redirects before returning success', async t => {
  const prior = globalThis.fetch;
  t.after(() => { globalThis.fetch = prior; });
  for (const failAt of ['auth', 'db', 'none']) {
    let calls = 0;
    globalThis.fetch = async (url, options) => {
      calls++;
      const isAuth = new URL(String(url)).pathname === '/auth/v1/user';
      assert.equal(options.redirect, 'error');
      if (failAt === (isAuth ? 'auth' : 'db')) throw new TypeError('redirect rejected');
      return reply(isAuth ? { id: owner } : []);
    };
    const res = responseMock();
    await handler({ method: 'GET', query: {}, headers: { authorization: 'Bearer fixture' } }, res);
    assert.equal(res.statusCode, failAt === 'none' ? 200 : 503);
    assert.equal(calls, failAt === 'auth' ? 1 : 2);
    if (failAt !== 'none') assert.equal(res.payload.code, 'AGENT_LEDGER_UNAVAILABLE');
  }
});

const canonicalCaseRunId = '20abcdef-0000-4000-8000-012345abcdef';
for (const [method, action] of [
  ['GET', undefined], ['POST', 'cancel'], ['DELETE', undefined], ['POST', 'review_stale'],
]) {
  test('valid uppercase run ID receives its canonical PostgreSQL receipt: ' + method + ' ' + (action || ''), async t => {
    const prior = globalThis.fetch;
    t.after(() => { globalThis.fetch = prior; });
    const queriedIds = [];
    globalThis.fetch = async (url, options) => {
      const u = new URL(String(url));
      if (u.pathname === '/auth/v1/user') return reply({ id: owner });
      assert.equal(u.searchParams.get('user_id'), 'eq.' + owner);
      const key = u.pathname.endsWith('/eyra_agent_actions') ? 'run_id' : 'id';
      const predicate = u.searchParams.get(key);
      // PostgreSQL uuid accepts any valid case and returns lowercase output.
      assert.equal(predicate.toLowerCase(), 'eq.' + canonicalCaseRunId);
      queriedIds.push(predicate);
      if (key === 'run_id') return reply([]);
      let row = { id: canonicalCaseRunId, user_id: owner, status: 'completed' };
      if (action === 'cancel') row = { ...row, status: 'cancelled', error_code: 'CANCEL_REQUESTED' };
      if (action === 'review_stale') {
        row = options.method === 'GET'
          ? { ...row, status: 'running', updated_at: new Date(Date.now() - 3_600_000).toISOString() }
          : { ...row, status: 'needs_review', error_code: 'STALE_RUN_REQUIRES_MANUAL_REVIEW' };
      }
      return reply([row]);
    };
    const id = canonicalCaseRunId.toUpperCase();
    const res = responseMock();
    await handler({ method, query: { id }, body: { id, action }, headers: { authorization: 'Bearer fixture' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(method === 'GET' ? res.payload.run.id : res.payload.run_id, canonicalCaseRunId);
    assert.ok(queriedIds.length >= 1);
    assert.ok(queriedIds.every(value => value === 'eq.' + canonicalCaseRunId));
  });
}

test('UUID case normalization does not authorize a foreign run', async t => {
  const prior = globalThis.fetch;
  t.after(() => { globalThis.fetch = prior; });
  let calls = 0;
  globalThis.fetch = async url => {
    calls++;
    const u = new URL(String(url));
    if (u.pathname === '/auth/v1/user') return reply({ id: owner });
    assert.equal(u.pathname, '/rest/v1/eyra_agent_runs');
    return reply([{ id: canonicalCaseRunId, user_id: runId, status: 'completed', response_text: 'private' }]);
  };
  const res = responseMock();
  await handler({ method: 'GET', query: { id: canonicalCaseRunId.toUpperCase() }, headers: { authorization: 'Bearer fixture' } }, res);
  assert.equal(res.statusCode, 503);
  assert.equal(calls, 2);
  assert.doesNotMatch(JSON.stringify(res.payload), /private/);
});
