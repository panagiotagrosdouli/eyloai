import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/eyra.js';

const savedEnv = Object.fromEntries([
  'VITE_SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY',
  'EYRA_AI_PROVIDER', 'OPENAI_API_KEY', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET',
  'STRIPE_PRO_PRICE_ID', 'STRIPE_FOUNDER_PRICE_ID',
].map((key) => [key, process.env[key]]));
Object.assign(process.env, {
  VITE_SUPABASE_URL: 'https://eyra-tools-test.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  SUPABASE_SECRET_KEY: 'sb_secret_test',
  EYRA_AI_PROVIDER: 'openai',
  OPENAI_API_KEY: 'sk-test-placeholder-only',
});
for (const key of ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRO_PRICE_ID', 'STRIPE_FOUNDER_PRICE_ID']) delete process.env[key];
after(() => Object.entries(savedEnv).forEach(([key, value]) => {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}));

function responseMock() {
  return {
    statusCode: 200, headers: {}, payload: null,
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; return this; },
    json(payload) { this.payload = payload; return this; },
  };
}

test('malformed usage reservation fails closed before contacting the model provider', async () => {
  const previousFetch = globalThis.fetch;
  let openAiCount = 0;
  globalThis.fetch = async (url) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) {
      return new Response(JSON.stringify([{ allowed: true, used: 'unknown' }]), { status: 200 });
    }
    if (address === 'https://api.openai.com/v1/responses') openAiCount += 1;
    throw new Error(`Unexpected request ${address}`);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' }, body: {
      prompt: 'Summarize this source.',
    } }, response);
    assert.equal(response.statusCode, 503);
    assert.equal(response.payload.code, 'USAGE_CONTROLS_UNAVAILABLE');
    assert.equal(openAiCount, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('explicit project request uses the authenticated RLS route and reports the verified record', async () => {
  const previousFetch = globalThis.fetch;
  const calls = [];
  let openAiCount = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    calls.push({ address, options });
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address === 'https://api.openai.com/v1/responses') {
      openAiCount += 1;
      const requestBody = JSON.parse(options.body);
      assert.ok(requestBody.tools.every(tool => /^[A-Za-z0-9_-]{1,64}$/.test(tool.name)));
      return new Response(JSON.stringify(openAiCount === 1 ? {
        id: 'resp_tool_call', status: 'completed', output: [{
          type: 'function_call', call_id: 'call_create_1', name: 'project_create',
          arguments: JSON.stringify({ title: 'Explainable diagnosis', description: 'Study project', goal: 'Evaluate explanations', milestones: 'Protocol\nData collection', tasks: 'Draft protocol', }),
        }],
      } : { id: 'resp_final', status: 'completed', output: [{ content: [{ type: 'output_text', text: 'Created project Explainable diagnosis (id: project-1).' }] }] }), { status: 200 });
    }
    if (address.includes('/rest/v1/projects?select=id,data,created_date,updated_date')) {
      assert.equal(options.method, 'POST');
      assert.equal(options.headers.authorization, 'Bearer user-access-token');
      const payload = JSON.parse(options.body);
      assert.equal(payload.user_id, 'user-a');
      return new Response(JSON.stringify([{ id: 'project-1', data: payload.data, created_date: '2026-11-11T00:00:00Z' }]), { status: 201 });
    }
    throw new Error(`Unexpected request ${address}`);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' }, body: {
      prompt: 'Create a project about explainable diagnosis and add milestones.',
      tool_intent: 'Create a project about explainable diagnosis and add milestones.', enable_project_tools: true, write_confirmed: true,
    } }, response);
    assert.equal(response.statusCode, 200);
    assert.match(response.payload.text, /Created project Explainable diagnosis/);
    assert.equal(response.payload.actions[0].status, 'succeeded');
    assert.equal(response.payload.actions[0].result.id, 'project-1');
    assert.equal(response.payload.actions[0].result.verified, true);
    assert.equal(calls.filter((call) => call.address.includes('/rest/v1/projects')).length, 1);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('a short follow-up rate limit retries only the final analysis and never replays the saved action', async () => {
  const previousFetch = globalThis.fetch;
  let openAiCount = 0;
  let projectWrites = 0;
  let firstFollowupBody;
  let retryFollowupBody;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address === 'https://api.openai.com/v1/responses') {
      openAiCount += 1;
      if (openAiCount === 1) {
        return new Response(JSON.stringify({
          id: 'resp_tool_call', status: 'completed', output: [{
            type: 'function_call', call_id: 'call_create_once', name: 'project.create',
            arguments: JSON.stringify({ title: 'Safe retry study', description: 'A study', goal: 'Test recovery', milestones: '', tasks: '' }),
          }],
        }), { status: 200 });
      }
      const body = JSON.parse(options.body);
      if (openAiCount === 2) {
        firstFollowupBody = body;
        return new Response(JSON.stringify({ error: { code: 'rate_limit_exceeded', message: 'Private provider details' } }), {
          status: 429, headers: { 'retry-after': '0' },
        });
      }
      retryFollowupBody = body;
      return new Response(JSON.stringify({
        id: 'resp_final_after_retry', status: 'completed',
        output: [{ content: [{ type: 'output_text', text: 'The project is saved and the final analysis is complete.' }] }],
      }), { status: 200 });
    }
    if (address.includes('/rest/v1/projects?select=id,data,created_date,updated_date')) {
      projectWrites += 1;
      const payload = JSON.parse(options.body);
      return new Response(JSON.stringify([{ id: 'project-once', data: payload.data, created_date: '2026-11-25T00:00:00Z' }]), { status: 201 });
    }
    throw new Error(`Unexpected request ${address}`);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' }, body: {
      prompt: 'Create a project about safe model recovery.',
      tool_intent: 'Create a project about safe model recovery.', enable_project_tools: true, write_confirmed: true,
    } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.text, 'The project is saved and the final analysis is complete.');
    assert.equal(openAiCount, 3);
    assert.equal(projectWrites, 1);
    assert.deepEqual(retryFollowupBody, firstFollowupBody);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('a persistent follow-up rate limit returns retry guidance while preserving completed actions', async () => {
  const previousFetch = globalThis.fetch;
  let openAiCount = 0;
  let projectWrites = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address === 'https://api.openai.com/v1/responses') {
      openAiCount += 1;
      if (openAiCount === 1) return new Response(JSON.stringify({
        id: 'resp_tool_call', status: 'completed', output: [{
          type: 'function_call', call_id: 'call_create_once', name: 'project.create',
          arguments: JSON.stringify({ title: 'Rate limited study', description: 'A study', goal: 'Test recovery', milestones: '', tasks: '' }),
        }],
      }), { status: 200 });
      return new Response(JSON.stringify({ error: { code: 'rate_limit_exceeded', message: 'Private provider details' } }), {
        status: 429, headers: { 'retry-after': openAiCount === 2 ? '0' : '17' },
      });
    }
    if (address.includes('/rest/v1/projects?select=id,data,created_date,updated_date')) {
      projectWrites += 1;
      const payload = JSON.parse(options.body);
      return new Response(JSON.stringify([{ id: 'project-once', data: payload.data, created_date: '2026-11-25T00:00:00Z' }]), { status: 201 });
    }
    throw new Error(`Unexpected request ${address}`);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' }, body: {
      prompt: 'Create a project about safe model recovery.',
      tool_intent: 'Create a project about safe model recovery.', enable_project_tools: true, write_confirmed: true,
    } }, response);
    assert.equal(response.statusCode, 503);
    assert.equal(response.payload.code, 'TOOL_FOLLOWUP_RATE_LIMITED');
    assert.equal(response.payload.retry_after_seconds, 17);
    assert.equal(response.headers['retry-after'], '17');
    assert.equal(response.payload.actions[0].status, 'succeeded');
    assert.equal(openAiCount, 3);
    assert.equal(projectWrites, 1);
    assert.doesNotMatch(JSON.stringify(response.payload), /Private provider details/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('follow-up quota exhaustion is not retried and reports the completed action for review', async () => {
  const previousFetch = globalThis.fetch;
  let openAiCount = 0;
  let projectWrites = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address === 'https://api.openai.com/v1/responses') {
      openAiCount += 1;
      if (openAiCount === 1) return new Response(JSON.stringify({
        id: 'resp_tool_call', status: 'completed', output: [{
          type: 'function_call', call_id: 'call_create_once', name: 'project.create',
          arguments: JSON.stringify({ title: 'Quota review study', description: 'A study', goal: 'Test quota handling', milestones: '', tasks: '' }),
        }],
      }), { status: 200 });
      return new Response(JSON.stringify({ error: { code: 'insufficient_quota', message: 'Private billing details' } }), {
        status: 429, headers: { 'retry-after': '1' },
      });
    }
    if (address.includes('/rest/v1/projects?select=id,data,created_date,updated_date')) {
      projectWrites += 1;
      const payload = JSON.parse(options.body);
      return new Response(JSON.stringify([{ id: 'project-once', data: payload.data, created_date: '2026-11-25T00:00:00Z' }]), { status: 201 });
    }
    throw new Error(`Unexpected request ${address}`);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' }, body: {
      prompt: 'Create a project about quota recovery.',
      tool_intent: 'Create a project about quota recovery.', enable_project_tools: true, write_confirmed: true,
    } }, response);
    assert.equal(response.statusCode, 503);
    assert.equal(response.payload.code, 'TOOL_FOLLOWUP_QUOTA_EXHAUSTED');
    assert.equal(response.payload.actions[0].status, 'succeeded');
    assert.equal(openAiCount, 2);
    assert.equal(projectWrites, 1);
    assert.doesNotMatch(JSON.stringify(response.payload), /Private billing details/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('project tool mode refuses a create tool call without explicit user intent', async () => {
  const previousFetch = globalThis.fetch;
  let projectWrites = 0;
  let openAiCount = 0;
  globalThis.fetch = async (url) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address === 'https://api.openai.com/v1/responses') {
      openAiCount += 1;
      return new Response(JSON.stringify(openAiCount === 1 ? {
        id: 'resp_tool_call', status: 'completed', output: [{
          type: 'function_call', call_id: 'call_create_1', name: 'project.create',
          arguments: JSON.stringify({ title: 'Should not exist', description: '', goal: '', milestones: '', tasks: '' }),
        }],
      } : { id: 'resp_final', status: 'completed', output: [{ content: [{ type: 'output_text', text: 'I could not create a project because you asked only for advice.' }] }] }), { status: 200 });
    }
    if (address.includes('/rest/v1/projects')) projectWrites += 1;
    throw new Error(`Unexpected request ${address}`);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' }, body: {
      prompt: 'What would be a good project about explainable diagnosis?',
      tool_intent: 'What would be a good project about explainable diagnosis?', enable_project_tools: true,
    } }, response);
    assert.equal(response.statusCode, 502);
    assert.equal(response.payload.code, 'TOOL_NOT_SELECTED');
    assert.equal(projectWrites, 0);
    assert.deepEqual(response.payload.actions, []);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('explicit paper-save request verifies DOI metadata and persists the Crossref record', async () => {
  const previousFetch = globalThis.fetch;
  let openAiCount = 0;
  let savedPayload;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address === 'https://api.openai.com/v1/responses') {
      openAiCount += 1;
      return new Response(JSON.stringify(openAiCount === 1 ? {
        id: 'resp_save_call', status: 'completed', output: [{
          type: 'function_call', call_id: 'call_save_1', name: 'library.save_paper',
          arguments: JSON.stringify({ doi: '10.1234/example', title: 'Verified paper title' }),
        }],
      } : { id: 'resp_save_final', status: 'completed', output: [{ content: [{ type: 'output_text', text: 'The verified paper is now in your Library.' }] }] }), { status: 200 });
    }
    if (address === 'https://api.crossref.org/works/10.1234%2Fexample') {
      return new Response(JSON.stringify({ message: {
        DOI: '10.1234/example', title: ['Verified paper title'],
        author: [{ given: 'Ada', family: 'Researcher' }],
        published: { 'date-parts': [[2024, 3, 1]] }, 'container-title': ['Journal of Tests'],
      } }), { status: 200 });
    }
    if (address.includes('/rest/v1/saved_papers?') && options.method !== 'POST') return new Response('[]', { status: 200 });
    if (address.includes('/rest/v1/saved_papers?') && options.method === 'POST') {
      savedPayload = JSON.parse(options.body);
      return new Response(JSON.stringify([{ id: 'paper-1', data: savedPayload.data, created_date: '2026-11-11T00:00:00Z' }]), { status: 201 });
    }
    throw new Error(`Unexpected request ${address}`);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' }, body: {
      prompt: 'Save this paper to my Library.',
      tool_intent: 'Save this paper to my Library.',
      enable_project_tools: true,
      write_confirmed: true,
    } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.actions[0].status, 'succeeded');
    assert.equal(response.payload.actions[0].result.id, 'paper-1');
    assert.equal(response.payload.actions[0].result.verified, true);
    assert.equal(savedPayload.data.source_id, 'doi:10.1234/example');
    assert.equal(savedPayload.data.authors, 'Ada Researcher');
    assert.equal(savedPayload.data.year, 2024);
    assert.equal(savedPayload.data.summary, '');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('mismatched DOI metadata cannot be saved even when the title matches', async () => {
  const previousFetch = globalThis.fetch;
  let modelCalls = 0;
  let writes = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address === 'https://api.openai.com/v1/responses') {
      modelCalls += 1;
      return new Response(JSON.stringify(modelCalls === 1 ? {
        id: 'doi_mismatch_call', status: 'completed', output: [{
          type: 'function_call', call_id: 'save_bad', name: 'library.save_paper',
          arguments: JSON.stringify({ doi: '10.1234/expected', title: 'Matching paper title' }),
        }],
      } : { id: 'doi_mismatch_final', status: 'completed',
        output: [{ content: [{ type: 'output_text', text: 'The paper was not saved.' }] }] }), { status: 200 });
    }
    if (address === 'https://api.crossref.org/works/10.1234%2Fexpected') {
      return new Response(JSON.stringify({ message: { DOI: '10.1234/different',
        title: ['Matching paper title'] } }), { status: 200 });
    }
    if (address.includes('/rest/v1/saved_papers?')) writes += 1;
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' }, body: {
      prompt: 'Save this paper to my Library.', write_confirmed: true, enable_project_tools: true,
    } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(writes, 0);
    assert.equal(response.payload.actions[0].status, 'failed');
    assert.match(response.payload.actions[0].error, /different DOI/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('a per-minute provider limit is waited out, before and after a saved action', async () => {
  const previousFetch = globalThis.fetch;
  const names = ['EYRA_AI_PROVIDER', 'AI_GATEWAY_BASE_URL', 'AI_GATEWAY_MODEL', 'AI_GATEWAY_API_KEY'];
  const previousEnv = Object.fromEntries(names.map(name => [name, process.env[name]]));
  Object.assign(process.env, {
    EYRA_AI_PROVIDER: 'gateway', AI_GATEWAY_BASE_URL: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1', AI_GATEWAY_MODEL: 'gpt-oss-120b',
  });
  delete process.env.AI_GATEWAY_API_KEY;
  // Without OpenAI error codes, as the real provider answers; 3 s is beyond the short retry.
  const limited = () => new Response(JSON.stringify({ message: 'Too many requests' }), { status: 429, headers: { 'retry-after': '3' } });
  let aiCalls = 0;
  let projectWrites = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address.endsWith('/v1/responses')) {
      aiCalls += 1;
      assert.equal(options.signal.aborted, false);
      if (aiCalls === 1 || aiCalls === 3) return limited();
      return new Response(JSON.stringify(aiCalls === 2 ? {
        id: 'r1', status: 'completed', output: [{
          type: 'function_call', call_id: 'call_once', name: 'project.create',
          arguments: JSON.stringify({ title: 'Patient study', description: 'A study', goal: 'Wait', milestones: '', tasks: '' }),
        }],
      } : {
        id: 'r2', status: 'completed', output: [{ content: [{ type: 'output_text', text: 'Saved and explained.' }] }],
      }), { status: 200 });
    }
    if (address.includes('/rest/v1/projects?select=id,data,created_date,updated_date')) {
      projectWrites += 1;
      return new Response(JSON.stringify([{ id: 'project-once', data: JSON.parse(options.body).data, created_date: '2026-11-25T00:00:00Z' }]), { status: 201 });
    }
    throw new Error(`Unexpected request ${address}`);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' }, body: {
      prompt: 'Create a project about patience.', tool_intent: 'Create a project about patience.',
      enable_project_tools: true, write_confirmed: true,
    } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.text, 'Saved and explained.');
    assert.equal(aiCalls, 4);
    assert.equal(projectWrites, 1);
  } finally {
    globalThis.fetch = previousFetch;
    for (const name of names) {
      if (previousEnv[name] === undefined) delete process.env[name]; else process.env[name] = previousEnv[name];
    }
  }
});
