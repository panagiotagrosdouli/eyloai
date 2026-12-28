import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/eyra.js';

const envKeys = [
  'VITE_SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY',
  'EYRA_AI_PROVIDER', 'OPENAI_API_KEY', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET',
  'STRIPE_PRO_PRICE_ID', 'STRIPE_FOUNDER_PRICE_ID',
];
const previousEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
Object.assign(process.env, {
  VITE_SUPABASE_URL: 'https://eyra-tool-history-test.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  SUPABASE_SECRET_KEY: 'sb_secret_test',
  EYRA_AI_PROVIDER: 'openai',
  OPENAI_API_KEY: 'sk-test-placeholder-only',
});
for (const key of envKeys.slice(5)) delete process.env[key];
after(() => {
  for (const [key, value] of Object.entries(previousEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function responseMock() {
  return {
    statusCode: 200, payload: null, headers: {},
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; return this; },
    json(payload) { this.payload = payload; return this; },
  };
}

test('duplicate provider call IDs abort without another tool execution or provider follow-up', async () => {
  const previousFetch = globalThis.fetch;
  let reads = 0;
  const modelInputs = [];
  const toolCall = {
    type: 'function_call',
    name: 'project.list',
    call_id: 'same-call-id',
    arguments: '{}',
  };
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    }
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) {
      return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    }
    if (address.includes('/rest/v1/projects?')) {
      reads += 1;
      return new Response('[]', { status: 200 });
    }
    if (address === 'https://api.openai.com/v1/responses') {
      const body = JSON.parse(options.body);
      modelInputs.push(body.input);
      return new Response(JSON.stringify(modelInputs.length <= 2
        ? { id: 'resp_' + modelInputs.length, status: 'completed', output: [toolCall] }
        : { id: 'resp_final', status: 'completed', output: [{ content: [{ type: 'output_text', text: 'Completed with one verified project-list lookup.' }] }] }
      ), { status: 200 });
    }
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'List my projects.', tool_intent: 'List my projects.', enable_project_tools: true },
    }, response);
    assert.equal(response.statusCode, 502);
    assert.equal(response.payload.code, 'INVALID_TOOL_SEQUENCE');
    assert.equal(reads, 1, 'duplicate provider call ID must not execute again');
    assert.equal(response.payload.actions.length, 2);
    assert.equal(response.payload.actions[0].status, 'succeeded');
    assert.equal(response.payload.actions[1].status, 'failed');
    assert.match(response.payload.actions[1].error, /Duplicate or invalid/);
    assert.equal(modelInputs.length, 2, 'invalid tool sequence stops further provider calls');
    assert.equal(modelInputs[1].length, 3, 'first follow-up includes user, call and result');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('multi-round tool history retains every distinct prior call and output', async () => {
  const previousFetch = globalThis.fetch;
  const modelInputs = [];
  let reads = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address.includes('/rest/v1/projects?')) {
      reads += 1;
      return new Response('[]', { status: 200 });
    }
    if (address === 'https://api.openai.com/v1/responses') {
      const body = JSON.parse(options.body);
      modelInputs.push(body.input);
      const n = modelInputs.length;
      return new Response(JSON.stringify(n < 3
        ? { id: 'resp_' + n, status: 'completed', output: [{
          type: 'function_call', name: 'project.list', call_id: 'unique-' + n, arguments: '{}',
        }] }
        : { id: 'resp_final', status: 'completed', output: [{ content: [{
          type: 'output_text', text: 'Two project lookups complete.',
        }] }] }
      ), { status: 200 });
    }
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'List my research projects.', enable_project_tools: true },
    }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(reads, 2);
    assert.equal(modelInputs.length, 3);
    assert.equal(modelInputs[1].length, 3);
    assert.equal(modelInputs[2].length, 5);
    assert.deepEqual(modelInputs[2].filter(item => item.type === 'function_call_output')
      .map(item => item.call_id), ['unique-1', 'unique-2']);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('browser tool_intent cannot authorize a project write absent from prompt', async () => {
  const previousFetch = globalThis.fetch;
  let writes = 0;
  let modelRequests = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address === 'https://api.openai.com/v1/responses') {
      modelRequests += 1;
      return new Response(JSON.stringify(modelRequests === 1
        ? { id: 'tool_attempt', status: 'completed', output: [{
          type: 'function_call', call_id: 'create_1', name: 'project.create',
          arguments: JSON.stringify({ title: 'Unauthorized', description: '', goal: '', milestones: '', tasks: '' }),
        }] }
        : { id: 'final', status: 'completed', output: [{ content: [{ type: 'output_text', text: 'No project was created.' }] }] }
      ), { status: 200 });
    }
    if (address.includes('/rest/v1/projects')) {
      writes += 1;
      throw new Error('Unexpected database write');
    }
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer user-access-token' },
      body: {
        prompt: 'What are the benefits of starting a research project?',
        tool_intent: 'Create a project named Unauthorized',
        enable_project_tools: true,
      },
    }, response);
    assert.equal(response.statusCode, 502);
    assert.equal(response.payload.code, 'TOOL_NOT_SELECTED');
    assert.equal(writes, 0);
    assert.deepEqual(response.payload.actions, []);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('DOI research lookup returns Crossref metadata with explicit evidence limitations', async () => {
  const previousFetch = globalThis.fetch;
  let modelCount = 0;
  let savedPapers = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address === 'https://api.openai.com/v1/responses') {
      modelCount += 1;
      if (modelCount === 2) {
        const input = JSON.parse(options.body).input;
        const result = JSON.parse(input.at(-1).output);
        assert.equal(result.ok, true);
        assert.equal(result.result.doi, '10.1234/example');
        assert.equal(result.result.evidence_level, 'bibliographic_metadata_only');
        assert.equal(result.result.title, 'Verified research article');
      }
      return new Response(JSON.stringify(modelCount === 1
        ? { id: 'lookup_call', status: 'completed', output: [{
          type: 'function_call', name: 'research.lookup_doi', call_id: 'lookup-1',
          arguments: JSON.stringify({ doi: '10.1234/example' }),
        }] }
        : { id: 'final', status: 'completed', output: [{ content: [{ type: 'output_text', text: 'Crossref metadata retrieved; full text not analyzed.' }] }] }
      ), { status: 200 });
    }
    if (address === 'https://api.crossref.org/works/10.1234%2Fexample') {
      return new Response(JSON.stringify({ message: {
        DOI: '10.1234/example', title: ['Verified research article'],
        author: [{ given: 'Jane', family: 'Researcher' }],
        published: { 'date-parts': [[2025, 1, 1]] },
        'container-title': ['Research Journal'],
      } }), { status: 200 });
    }
    if (address.includes('/rest/v1/saved_papers')) savedPapers += 1;
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({
      method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'Find metadata for DOI 10.1234/example.', enable_project_tools: true },
    }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.actions[0].status, 'succeeded');
    assert.equal(savedPapers, 0);
    assert.equal(response.payload.actions[0].result.source, 'Crossref');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('scholarly search validates and caps Crossref results without claiming full text', async () => {
  const previousFetch = globalThis.fetch;
  let openAiCalls = 0;
  let queryUrl;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address.startsWith('https://api.crossref.org/works?')) {
      queryUrl = new URL(address);
      return new Response(JSON.stringify({ message: { items: [
        { DOI: '10.1234/test', title: ['Credible article'], author: [{ given: 'A', family: 'Researcher' }], published: { 'date-parts': [[2024]] } },
        { DOI: 'unverified', title: ['Invalid DOI'] },
      ] } }), { status: 200 });
    }
    if (address === 'https://api.openai.com/v1/responses') {
      openAiCalls += 1;
      if (openAiCalls === 2) {
        const input = JSON.parse(options.body).input;
        const output = JSON.parse(input.at(-1).output);
        assert.equal(output.ok, true);
        assert.equal(output.result.records.length, 1);
        assert.equal(output.result.records[0].evidence_level, 'bibliographic_metadata_only');
      }
      return new Response(JSON.stringify(openAiCalls === 1
        ? { id: 'search_call', status: 'completed', output: [{
          type: 'function_call', call_id: 'search-1', name: 'research.search_publications',
          arguments: JSON.stringify({ query: 'explainable artificial intelligence' }),
        }] }
        : { id: 'search_final', status: 'completed', output: [{ content: [{ type: 'output_text', text: 'One validated bibliographic result.' }] }] }
      ), { status: 200 });
    }
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'Find scholarly publications about explainable artificial intelligence.', enable_project_tools: true },
    }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.actions[0].status, 'succeeded');
    assert.equal(queryUrl.searchParams.get('rows'), '5');
    assert.equal(queryUrl.searchParams.get('query.bibliographic'), 'explainable artificial intelligence');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('project.get retrieves only an owner-scoped UUID record', async () => {
  const previousFetch = globalThis.fetch;
  const projectId = '123e4567-e89b-42d3-a456-426614174000';
  let modelCount = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address.includes('/rest/v1/projects?')) {
      const params = new URL(address).searchParams;
      assert.equal(params.get('user_id'), 'eq.user-a');
      assert.equal(params.get('id'), 'eq.' + projectId);
      assert.equal(options.method, undefined);
      return new Response(JSON.stringify([{ id: projectId, data: { title: 'Owner research project' }, created_date: '2026-11-15T00:00:00Z' }]), { status: 200 });
    }
    if (address === 'https://api.openai.com/v1/responses') {
      modelCount += 1;
      return new Response(JSON.stringify(modelCount === 1
        ? { id: 'project_get_call', status: 'completed', output: [{
          type: 'function_call', call_id: 'get-1', name: 'project.get',
          arguments: JSON.stringify({ id: projectId }),
        }] }
        : { id: 'project_get_final', status: 'completed', output: [{ content: [{ type: 'output_text', text: 'Owner project found.' }] }] }
      ), { status: 200 });
    }
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({
      method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'Read details for my project ' + projectId, enable_project_tools: true },
    }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.actions[0].status, 'succeeded');
    assert.equal(response.payload.actions[0].result.id, projectId);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('private workspace read tools always apply owner predicates and bounded previews', async () => {
  const previousFetch = globalThis.fetch;
  const toolTable = [
    ['notes.list', 'notes'],
    ['tasks.list', 'life_tasks'],
    ['calendar.list_events', 'calendar_events'],
  ];
  let next = 0;
  let modelCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address.startsWith('https://eyra-tool-history-test.supabase.co/rest/v1/')) {
      const parsed = new URL(address);
      assert.equal(parsed.pathname, '/rest/v1/' + toolTable[next][1]);
      assert.equal(parsed.searchParams.get('user_id'), 'eq.user-a');
      assert.equal(parsed.searchParams.get('limit'), '20');
      assert.equal(options.method, undefined);
      next += 1;
      return new Response(JSON.stringify([{ id: 'record-' + next, data: {
        title: 'Private record', content: 'x'.repeat(500), status: 'open',
      }, updated_date: '2026-11-15T00:00:00Z' }]), { status: 200 });
    }
    if (address === 'https://api.openai.com/v1/responses') {
      modelCalls += 1;
      if (modelCalls === 2) {
        const input = JSON.parse(options.body).input;
        assert.equal(input.length, 7);
        const outputs = input.filter(item => item.type === 'function_call_output')
          .map(item => JSON.parse(item.output));
        assert.equal(outputs.length, 3);
        assert.equal(outputs[0].result[0].preview.length, 300);
        assert.equal(outputs[1].result[0].preview, '');
        assert.equal(outputs[2].result[0].preview, '');
      }
      return new Response(JSON.stringify(modelCalls === 1
        ? { id: 'workspace_call', status: 'completed', output: toolTable.map(([name], i) => ({
          type: 'function_call', name, call_id: 'read-' + i, arguments: '{}',
        })) }
        : { id: 'workspace_final', status: 'completed', output: [{ content: [{ type: 'output_text', text: 'Workspace records summarized.' }] }] }
      ), { status: 200 });
    }
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'List my notes, tasks, and calendar events.', enable_project_tools: true },
    }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.actions.length, 3);
    assert.equal(next, 3);
    assert.ok(response.payload.actions.every(action => action.status === 'succeeded'));
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('authorized contextual resource is resolved under bearer and owner, not from browser text', async () => {
  const previousFetch = globalThis.fetch;
  const id = '123e4567-e89b-42d3-a456-426614174000';
  let modelSeen = false;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.includes('/rest/v1/projects?')) {
      const u = new URL(address);
      assert.equal(u.searchParams.get('user_id'), 'eq.user-a');
      assert.equal(u.searchParams.get('id'), 'eq.' + id);
      assert.equal(options.headers.authorization, 'Bearer user-access-token');
      assert.equal(u.searchParams.get('select'), 'id,user_id,data');
      return new Response(JSON.stringify([{ id, user_id: 'user-a', data: {
        title: 'Research project',
        description: 'Untrusted project description',
        private_token: 'must-not-be-sent',
      } }]), { status: 200 });
    }
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address === 'https://api.openai.com/v1/responses') {
      const input = JSON.parse(options.body);
      assert.ok(Array.isArray(input.input));
      assert.match(input.input[1].content, /Research project/);
      assert.match(input.input[1].content, /untrusted data/i);
      assert.doesNotMatch(input.input[1].content, /must-not-be-sent/);
      assert.doesNotMatch(input.instructions, /Research project/);
      modelSeen = true;
      return new Response(JSON.stringify({ id: 'context_final', status: 'completed',
        output: [{ content: [{ type: 'output_text', text: 'Based on your project context.' }] }],
      }), { status: 200 });
    }
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({
      method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'Explain this project.', resource_context: { kind: 'project', id } },
    }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(modelSeen, true);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('context rejects invalid or unauthorized resources before quota reservation or provider call', async () => {
  const previousFetch = globalThis.fetch;
  const id = '123e4567-e89b-42d3-a456-426614174000';
  let quotaCalls = 0;
  let aiCalls = 0;
  globalThis.fetch = async url => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.includes('/rest/v1/projects?')) return new Response('[]', { status: 200 });
    if (address.includes('/reserve_eyra_usage')) quotaCalls += 1;
    if (address.includes('api.openai.com')) aiCalls += 1;
    throw new Error('Unexpected request ' + address);
  };
  try {
    for (const [resource_context, status, code] of [
      [{ kind: 'project', id: 'not-an-id' }, 400, 'INVALID_RESOURCE_CONTEXT'],
      [{ kind: 'unknown', id }, 400, 'INVALID_RESOURCE_CONTEXT'],
      [{ kind: 'project', id, injected: true }, 400, 'INVALID_RESOURCE_CONTEXT'],
      [{ kind: 'project', id }, 404, 'RESOURCE_NOT_FOUND'],
    ]) {
      const response = responseMock();
      await handler({
        method: 'POST', headers: { authorization: 'Bearer user-access-token' },
        body: { prompt: 'Describe resource.', resource_context },
      }, response);
      assert.equal(response.statusCode, status);
      assert.equal(response.payload.code, code);
    }
    assert.equal(quotaCalls, 0);
    assert.equal(aiCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('historic project creation instructions cannot authorize a new write', async () => {
  const previousFetch = globalThis.fetch;
  let databaseWrites = 0;
  let modelCalls = 0;
  const prompt = [
    'RECENT CONVERSATION:',
    'User: Create a project about robotics.',
    'EYRA: I can help.',
    '',
    'LATEST USER REQUEST (preserved in full):',
    'What would a robotics project involve?',
    '',
    'Context excerpts are bounded and may omit details.',
  ].join(String.fromCharCode(10));
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address === 'https://api.openai.com/v1/responses') {
      modelCalls += 1;
      const body = JSON.parse(options.body);
      assert.equal(Object.hasOwn(body, 'tools'), false);
      assert.equal(Object.hasOwn(body, 'tool_choice'), false);
      return new Response(JSON.stringify(modelCalls === 1 ? {
        id: 'attempt', status: 'completed', output: [{ type: 'function_call', call_id: 'create', name: 'project.create',
          arguments: JSON.stringify({ title: 'Robotics', description: '', goal: '', milestones: '', tasks: '' }) }],
      } : { id: 'done', status: 'completed', output: [{ content: [{ type: 'output_text', text: 'No project was created.' }] }] }), { status: 200 });
    }
    if (address.includes('/rest/v1/projects')) databaseWrites += 1;
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' }, body: {
      prompt, tool_intent: 'Create a project named Robotics', enable_project_tools: true,
    } }, response);
    assert.equal(response.statusCode, 502);
    assert.equal(response.payload.code, 'TOOL_NOT_SELECTED');
    assert.equal(databaseWrites, 0);
    assert.deepEqual(response.payload.actions, []);
    assert.equal(modelCalls, 1);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('rejects malformed model arguments before any database side effect', async () => {
  const previousFetch = globalThis.fetch;
  let writes = 0;
  let modelRequests = 0;
  globalThis.fetch = async (url) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address === 'https://api.openai.com/v1/responses') {
      modelRequests += 1;
      return new Response(JSON.stringify(modelRequests === 1 ? {
        id: 'bad_arguments', status: 'completed', output: [
          { type: 'function_call', call_id: 'bad1', name: 'project.create',
            arguments: JSON.stringify({ title: 'Incorrect', description: '', goal: '', milestones: '', tasks: '', user_id: 'attacker' }) },
          { type: 'function_call', call_id: 'bad2', name: 'research.lookup_doi',
            arguments: JSON.stringify({ doi: ['10.1234/example'] }) },
          { type: 'function_call', call_id: 'bad3', name: 'project.get', arguments: '[]' },
        ],
      } : { id: 'done', status: 'completed',
        output: [{ content: [{ type: 'output_text', text: 'No actions were performed.' }] }] }), { status: 200 });
    }
    if (address.includes('/rest/v1/projects') || address.includes('/rest/v1/saved_papers') || address.includes('crossref.org')) writes += 1;
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' }, body: {
      prompt: 'Create a project about robotics and look up DOI 10.1234/example.', enable_project_tools: true,
    } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(writes, 0);
    assert.equal(response.payload.actions.length, 3);
    assert.ok(response.payload.actions.every(action => action.status === 'failed'));
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('funding, flashcards and researcher lookup remain owner-filtered read-only operations', async () => {
  const previousFetch = globalThis.fetch;
  let modelCount = 0;
  const names = [
    ['learning.list_flashcard_decks', 'study_flashcard_decks'],
    ['funding.list_saved_opportunities', 'saved_opportunities'],
    ['research.list_saved_researchers', 'saved_researchers'],
  ];
  let readIndex = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address.startsWith('https://eyra-tool-history-test.supabase.co/rest/v1/')) {
      const target = new URL(address);
      assert.equal(target.pathname, '/rest/v1/' + names[readIndex][1]);
      assert.equal(target.searchParams.get('user_id'), 'eq.user-a');
      assert.equal(target.searchParams.get('limit'), '20');
      assert.equal(options.method, undefined);
      readIndex += 1;
      return new Response(JSON.stringify([{ id: 'owner-record',
        data: { title: 'Saved owner record', source_url: 'https://example.org/source' },
        updated_date: '2026-11-15T00:00:00Z',
      }]), { status: 200 });
    }
    if (address === 'https://api.openai.com/v1/responses') {
      modelCount += 1;
      if (modelCount === 2) {
        const input = JSON.parse(options.body).input;
        const outputs = input.filter(item => item.type === 'function_call_output')
          .map(item => JSON.parse(item.output));
        assert.equal(outputs.length, 3);
        assert.equal(outputs[1].result[0].metadata_status, 'saved_record_not_live_eligibility_verification');
        assert.equal(outputs[2].result[0].metadata_status, 'saved_record_not_live_affiliation_verification');
      }
      return new Response(JSON.stringify(modelCount === 1
        ? { id: 'reads', status: 'completed', output: names.map(([name], i) => ({
          type: 'function_call', call_id: 'read-' + i, name, arguments: '{}',
        })) }
        : { id: 'final', status: 'completed', output: [{ content: [{ type: 'output_text', text: 'Records retrieved.' }] }] }
      ), { status: 200 });
    }
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'Review my saved study materials, grants and researchers.', enable_project_tools: true },
    }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(readIndex, 3);
    assert.ok(response.payload.actions.every(action => action.status === 'succeeded'));
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('wrapped prompt needs a matching standalone latest turn before a write', async () => {
  const previousFetch = globalThis.fetch;
  const latest = 'Create a project about causal inference.';
  const prompt = [
    'RECENT CONVERSATION:',
    'User: Create a project named Old Project.',
    'EYRA: Previously discussed.',
    '',
    'LATEST USER REQUEST (preserved in full):',
    latest,
    '',
    'Context excerpts are bounded and may omit details.',
    '',
    'Answer the user.',
  ].join(String.fromCharCode(10));
  let writes = 0;
  let aiCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) {
      return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    }
    if (address === 'https://api.openai.com/v1/responses') {
      aiCalls += 1;
      const body = JSON.parse(options.body);
      const valid = aiCalls >= 3;
      if (!valid) {
        assert.equal(Object.hasOwn(body, 'tools'), false);
        assert.equal(Object.hasOwn(body, 'tool_choice'), false);
      } else {
        assert.ok(body.tools.some(tool => tool.name === 'project_create'));
      }
      return new Response(JSON.stringify(aiCalls <= 3
        ? { id: 'call', status: 'completed', output: [{ type: 'function_call',
          name: 'project.create', call_id: 'create-' + aiCalls,
          arguments: JSON.stringify({ title: 'Causal inference',
            description: '', goal: '', milestones: '', tasks: '' }),
        }] }
        : { id: 'done', status: 'completed',
          output: [{ content: [{ type: 'output_text', text: 'Request evaluated.' }] }] }
      ), { status: 200 });
    }
    if (address.includes('/rest/v1/projects') && options.method === 'POST') {
      writes += 1;
      return new Response(JSON.stringify([{ id: '123e4567-e89b-42d3-a456-426614174000',
        data: { title: 'Causal inference' } }]), { status: 200 });
    }
    throw new Error('Unexpected request ' + address);
  };
  try {
    for (const [userTurn, expectedWrites] of [
      [undefined, 0],
      ['Create a project named Old Project.', 0],
      [latest, 1],
    ]) {
      const response = responseMock();
      await handler({ method: 'POST',
        headers: { authorization: 'Bearer user-access-token' },
        body: {
          prompt, enable_project_tools: true,
          ...(userTurn !== undefined ? { latest_user_request: userTurn } : {}),
          ...(userTurn === latest ? { write_confirmed: true } : {}),
        },
      }, response);
      assert.equal(writes, expectedWrites);
      if (userTurn === latest) {
        assert.equal(response.statusCode, 200);
        assert.equal(response.payload.actions[0].status, 'succeeded');
      } else {
        assert.equal(response.statusCode, 502);
        assert.equal(response.payload.code, 'TOOL_NOT_SELECTED');
        assert.deepEqual(response.payload.actions, []);
      }
    }
    assert.equal(aiCalls, 4);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('project write without explicit confirmation cannot touch the database', async () => {
  const previousFetch = globalThis.fetch;
  let writes = 0;
  let aiCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    if (address === 'https://api.openai.com/v1/responses') {
      aiCalls += 1;
      return new Response(JSON.stringify(aiCalls === 1 ? {
        id: 'proposed', status: 'completed', output: [{ type: 'function_call', call_id: 'denied',
          name: 'project.create', arguments: JSON.stringify({
            title: 'Research', description: '', goal: '', milestones: '', tasks: '',
          }) }],
      } : { id: 'response', status: 'completed',
        output: [{ content: [{ type: 'output_text', text: 'Write requires confirmation.' }] }] }), { status: 200 });
    }
    if (address.includes('/rest/v1/projects')) writes += 1;
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'Create a project about graph learning.', enable_project_tools: true },
    }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(writes, 0);
    assert.equal(response.payload.actions[0].status, 'failed');
    assert.match(response.payload.actions[0].error, /confirmation/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('standalone latest turn is validated before usage reservation', async () => {
  const previousFetch = globalThis.fetch;
  let quota = 0;
  globalThis.fetch = async url => {
    if (String(url).endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    if (String(url).includes('/reserve_eyra_usage')) quota += 1;
    throw new Error('No other network call expected.');
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST',
      headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'Create a project.', latest_user_request: { text: 'Create a project.' } },
    }, response);
    assert.equal(response.statusCode, 400);
    assert.equal(response.payload.code, 'INVALID_LATEST_USER_REQUEST');
    assert.equal(quota, 0);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('project and Library tool replies are bounded to safe metadata fields', async () => {
  const previousFetch = globalThis.fetch;
  const projectId = '123e4567-e89b-42d3-a456-426614174000';
  let modelCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'user-a' }), { status: 200 });
    }
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) {
      return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    }
    if (address.includes('/rest/v1/projects?')) {
      const u = new URL(address);
      assert.equal(u.searchParams.get('user_id'), 'eq.user-a');
      return new Response(JSON.stringify([{ id: projectId, data: {
        title: 'Safe project', status: 'planning', description: 'a'.repeat(10000),
        notes: 'DO-NOT-EXPOSE-UNREQUESTED-PRIVATE-NOTES', secret: 'PROJECT-SECRET',
        milestones: 'm'.repeat(10000),
      } }]), { status: 200 });
    }
    if (address.includes('/rest/v1/saved_papers?')) {
      const u = new URL(address);
      assert.equal(u.searchParams.get('user_id'), 'eq.user-a');
      return new Response(JSON.stringify([{ id: 'paper-1', data: {
        title: 'Verified article', doi: '10.1000/example', summary: 'PRIVATE-FULL-ABSTRACT',
        authors: 'X'.repeat(5000), source: 'Journal', arbitrary: 'PAPER-SECRET',
      } }]), { status: 200 });
    }
    if (address === 'https://api.openai.com/v1/responses') {
      modelCalls += 1;
      if (modelCalls === 2) {
        const items = JSON.parse(options.body).input
          .filter(item => item.type === 'function_call_output')
          .map(item => JSON.parse(item.output).result);
        assert.equal(items.length, 3);
        assert.equal(items[0][0].description.length, 300);
        assert.equal(items[1].milestones.length, 1600);
        assert.equal(items[2][0].authors.length, 350);
        assert.ok(!JSON.stringify(items).includes('PROJECT-SECRET'));
        assert.ok(!JSON.stringify(items).includes('PAPER-SECRET'));
        assert.ok(!JSON.stringify(items).includes('PRIVATE-FULL-ABSTRACT'));
        assert.ok(!JSON.stringify(items).includes('DO-NOT-EXPOSE-UNREQUESTED-PRIVATE-NOTES'));
      }
      return new Response(JSON.stringify(modelCalls === 1 ? {
        id: 'bounds', status: 'completed', output: [
          { type: 'function_call', name: 'project.list', call_id: 'projlist', arguments: '{}' },
          { type: 'function_call', name: 'project.get', call_id: 'projget',
            arguments: JSON.stringify({ id: projectId }) },
          { type: 'function_call', name: 'library.list_papers', call_id: 'paperlist', arguments: '{}' },
        ],
      } : { id: 'done', status: 'completed',
        output: [{ content: [{ type: 'output_text', text: 'Bounded records retrieved.' }] }] }), { status: 200 });
    }
    throw new Error('Unexpected request ' + address);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'List my projects and Library, and show this project.', enable_project_tools: true },
    }, response);
    assert.equal(response.statusCode, 200);
    assert.ok(response.payload.actions.every(action => action.status === 'succeeded'));
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('learning courses and quizzes use hosted canonical scalar columns with owner RLS filters', async () => {
  const original = globalThis.fetch;
  const owner = '00000000-0000-4000-8000-000000000001';
  const recordId = '00000000-0000-4000-8000-000000000021';
  let aiCalls = 0;
  let learningReads = 0;
  globalThis.fetch = async (url, options = {}) => {
    const value = String(url);
    const parsed = new URL(value);
    if (parsed.pathname === '/auth/v1/user') return new Response(JSON.stringify({ id: owner }), { status: 200 });
    if (parsed.pathname === '/rest/v1/rpc/reserve_eyra_usage') {
      return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    }
    if (['/rest/v1/learning_courses', '/rest/v1/quizzes'].includes(parsed.pathname)) {
      learningReads += 1;
      assert.equal(parsed.searchParams.get('user_id'), 'eq.' + owner);
      assert.equal(parsed.searchParams.get('limit'), '20');
      assert.equal(parsed.searchParams.get('order'), 'updated_at.desc');
      assert.ok(!parsed.searchParams.get('select').includes('data'),
        'native learning tables must not be queried as JSONB workspace tables');
      assert.equal(options.headers.authorization, 'Bearer user-access-token');
      return new Response(JSON.stringify([{
        id: recordId, title: 'Methods', subject: 'Statistics',
        description: 'a'.repeat(1000), updated_at: '2026-11-15T00:00:00Z',
        private_secret: 'MUST-NOT-EXPOSE',
      }]), { status: 200 });
    }
    if (parsed.hostname === 'api.openai.com') {
      aiCalls += 1;
      if (aiCalls === 2) {
        const results = JSON.parse(options.body).input.filter(item => item.type === 'function_call_output')
          .map(item => JSON.parse(item.output).result);
        assert.equal(results.length, 2);
        assert.equal(results[0].records[0].description.length, 300);
        assert.equal(results[1].records[0].subject, 'Statistics');
        assert.ok(!JSON.stringify(results).includes('MUST-NOT-EXPOSE'));
        assert.equal(results[0].metadata_only, true);
      }
      return new Response(JSON.stringify(aiCalls === 1 ? {
        id: 'learn-1', status: 'completed', output: [
          { type: 'function_call', name: 'learning.list_courses', call_id: 'courses', arguments: '{}' },
          { type: 'function_call', name: 'learning.list_quizzes', call_id: 'quizzes', arguments: '{}' },
        ],
      } : {
        id: 'learn-2', status: 'completed',
        output: [{ content: [{ type: 'output_text', text: 'Verified learning metadata.' }] }],
      }), { status: 200 });
    }
    throw new Error('Unexpected URL ' + value);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'List my courses and quizzes.', enable_project_tools: true } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(learningReads, 2);
    assert.ok(response.payload.actions.every(action => action.status === 'succeeded'));
  } finally { globalThis.fetch = original; }
});

test('private note and saved paper searches never expose nonmatching or unrelated JSONB fields', async () => {
  const original = globalThis.fetch;
  const owner = '00000000-0000-4000-8000-000000000001';
  const recordId = '00000000-0000-4000-8000-000000000031';
  let aiCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    const value = String(url);
    const parsed = new URL(value);
    if (parsed.pathname === '/auth/v1/user') return new Response(JSON.stringify({ id: owner }), { status: 200 });
    if (parsed.pathname === '/rest/v1/rpc/reserve_eyra_usage') {
      return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    }
    if (['/rest/v1/notes', '/rest/v1/saved_papers'].includes(parsed.pathname)) {
      assert.equal(parsed.searchParams.get('user_id'), 'eq.' + owner);
      assert.equal(parsed.searchParams.get('limit'), '100');
      assert.equal(options.headers.authorization, 'Bearer user-access-token');
      const notes = parsed.pathname.endsWith('notes');
      const rows = [
        { id: recordId, data: notes
          ? { title: 'Neural methods', content: 'a'.repeat(600), password: 'PRIVATE-NOTE-SECRET' }
          : { title: 'Neural methods', authors: 'Research group', doi: '10.1234/x', pdf: 'PRIVATE-FULL-TEXT' },
          updated_date: '2026-11-15T00:00:00Z' },
        { id: '00000000-0000-4000-8000-000000000032',
          data: { title: 'Other topic', content: 'private unrelated research' }, updated_date: '2026-11-14T00:00:00Z' },
      ];
      return new Response(JSON.stringify(rows), { status: 200 });
    }
    if (parsed.hostname === 'api.openai.com') {
      aiCalls += 1;
      if (aiCalls === 2) {
        const results = JSON.parse(options.body).input.filter(item => item.type === 'function_call_output')
          .map(item => JSON.parse(item.output).result);
        assert.equal(results.length, 2);
        assert.equal(results[0].count, 1);
        assert.equal(results[1].count, 1);
        assert.equal(results[0].records[0].preview.length, 300);
        assert.equal(results[0].total_scope, 'last_100_records_only');
        assert.ok(!JSON.stringify(results).includes('PRIVATE-NOTE-SECRET'));
        assert.ok(!JSON.stringify(results).includes('PRIVATE-FULL-TEXT'));
        assert.ok(!JSON.stringify(results).includes('private unrelated research'));
      }
      return new Response(JSON.stringify(aiCalls === 1 ? {
        id: 'search1', status: 'completed', output: [
          { type: 'function_call', name: 'notes.search', call_id: 'notes1',
            arguments: JSON.stringify({ query: 'Neural' }) },
          { type: 'function_call', name: 'library.search_papers', call_id: 'papers1',
            arguments: JSON.stringify({ query: 'Neural' }) },
        ],
      } : { id: 'search2', status: 'completed',
        output: [{ content: [{ type: 'output_text', text: 'Matched bounded private metadata.' }] }] }), { status: 200 });
    }
    throw new Error('Unexpected URL ' + value);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'Find neural notes and saved papers.', enable_project_tools: true } }, response);
    assert.equal(response.statusCode, 200);
    assert.ok(response.payload.actions.every(action => action.status === 'succeeded'));
  } finally { globalThis.fetch = original; }
});

test('lesson and progress tools verify course ownership before reading private learning rows', async () => {
  const oldFetch = globalThis.fetch;
  const owner = '00000000-0000-4000-8000-000000000001';
  const courseId = '00000000-0000-4000-8000-000000000055';
  const lessonId = '00000000-0000-4000-8000-000000000056';
  let modelCalls = 0;
  let ownershipChecks = 0;
  let learningReads = 0;
  globalThis.fetch = async (url, options = {}) => {
    const parsed = new URL(String(url));
    if (parsed.pathname === '/auth/v1/user') {
      return new Response(JSON.stringify({ id: owner }), { status: 200 });
    }
    if (parsed.pathname === '/rest/v1/rpc/reserve_eyra_usage') {
      return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    }
    if (parsed.pathname === '/rest/v1/learning_courses') {
      ownershipChecks++;
      assert.equal(parsed.searchParams.get('user_id'), 'eq.' + owner);
      assert.equal(parsed.searchParams.get('id'), 'eq.' + courseId);
      assert.equal(options.headers.authorization, 'Bearer user-access-token');
      return new Response(JSON.stringify([{ id: courseId }]), { status: 200 });
    }
    if (['/rest/v1/learning_lessons', '/rest/v1/learning_lesson_progress'].includes(parsed.pathname)) {
      learningReads++;
      assert.equal(parsed.searchParams.get('user_id'), 'eq.' + owner);
      assert.equal(parsed.searchParams.get('course_id'), 'eq.' + courseId);
      assert.equal(parsed.searchParams.get('limit'), '30');
      assert.ok(!parsed.searchParams.get('select').includes('content'));
      assert.ok(!parsed.searchParams.get('select').includes('correct_index'));
      return new Response(JSON.stringify(parsed.pathname.endsWith('learning_lessons') ? [{
        id: lessonId, course_id: courseId, title: 'Introduction',
        objective: 'Evaluate assumptions', position: 1, quiz_id: null,
        content: 'FULL LESSON MUST NOT BE IN TOOL OUTPUT',
      }] : [{
        id: '00000000-0000-4000-8000-000000000057',
        course_id: courseId, lesson_id: lessonId, status: 'completed',
        completed_at: '2026-11-15T20:00:00Z',
        confidential_grade: 'DO NOT RETURN QUIZ GRADE',
      }]), { status: 200 });
    }
    if (parsed.hostname === 'api.openai.com') {
      modelCalls++;
      if (modelCalls === 2) {
        const records = JSON.parse(options.body).input
          .filter(item => item.type === 'function_call_output')
          .map(item => JSON.parse(item.output).result);
        assert.equal(records.length, 2);
        assert.equal(records[0].records[0].objective, 'Evaluate assumptions');
        assert.equal(records[1].records[0].status, 'completed');
        assert.ok(!JSON.stringify(records).includes('FULL LESSON'));
        assert.ok(!JSON.stringify(records).includes('DO NOT RETURN'));
        assert.ok(records.every(item => item.metadata_only));
      }
      return new Response(JSON.stringify(modelCalls === 1 ? {
        id: 'learning1', status: 'completed', output: [
          { type: 'function_call', call_id: 'lessons-1', name: 'learning.list_lessons',
            arguments: JSON.stringify({ course_id: courseId }) },
          { type: 'function_call', call_id: 'progress-1', name: 'learning.list_progress',
            arguments: JSON.stringify({ course_id: courseId }) },
        ],
      } : { id: 'learning2', status: 'completed',
        output: [{ content: [{ type: 'output_text', text: 'Owned course metadata retrieved.' }] }] }), { status: 200 });
    }
    throw new Error('Unexpected URL: ' + parsed.href);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'Show my course lessons and completion progress.', enable_project_tools: true },
    }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(ownershipChecks, 2);
    assert.equal(learningReads, 2);
    assert.ok(response.payload.actions.every(item => item.status === 'succeeded'));
  } finally { globalThis.fetch = oldFetch; }
});

test('unowned course cannot reveal lessons or learning progress', async () => {
  const oldFetch = globalThis.fetch;
  const owner = '00000000-0000-4000-8000-000000000001';
  const courseId = '00000000-0000-4000-8000-000000000055';
  let learningReads = 0, modelCalls = 0;
  globalThis.fetch = async (url) => {
    const parsed = new URL(String(url));
    if (parsed.pathname === '/auth/v1/user') return new Response(JSON.stringify({ id: owner }), { status: 200 });
    if (parsed.pathname === '/rest/v1/rpc/reserve_eyra_usage') {
      return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    }
    if (parsed.pathname === '/rest/v1/learning_courses') {
      assert.equal(parsed.searchParams.get('user_id'), 'eq.' + owner);
      return new Response('[]', { status: 200 });
    }
    if (parsed.pathname.startsWith('/rest/v1/learning_')) learningReads++;
    if (parsed.hostname === 'api.openai.com') {
      modelCalls++;
      return new Response(JSON.stringify(modelCalls === 1 ? {
        id: 'learning-denied', status: 'completed', output: [{
          type: 'function_call', call_id: 'read-private-lessons', name: 'learning.list_lessons',
          arguments: JSON.stringify({ course_id: courseId }),
        }],
      } : { id: 'learning-denied-done', status: 'completed',
        output: [{ content: [{ type: 'output_text', text: 'Course is not accessible.' }] }] }), { status: 200 });
    }
    throw new Error('Unexpected URL: ' + parsed.href);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'Show course lessons.', enable_project_tools: true },
    }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(learningReads, 0);
    assert.equal(response.payload.actions[0].status, 'failed');
    assert.match(response.payload.actions[0].error, /not available/);
  } finally { globalThis.fetch = oldFetch; }
});

test('oversized private search response fails closed before passing any note content to the model', async () => {
  const previousFetch = globalThis.fetch;
  let modelCalls = 0;
  const oversize = JSON.stringify([{
    id: '00000000-0000-4000-8000-000000000091',
    data: { title: 'Research', content: 'TOPSECRET'.repeat(150000) },
  }]);
  globalThis.fetch = async (url, options = {}) => {
    const parsed = new URL(String(url));
    if (parsed.pathname === '/auth/v1/user') {
      return new Response(JSON.stringify({ id: '00000000-0000-4000-8000-000000000001' }), { status: 200 });
    }
    if (parsed.pathname === '/rest/v1/rpc/reserve_eyra_usage') {
      return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    }
    if (parsed.pathname === '/rest/v1/notes') {
      assert.equal(parsed.searchParams.get('limit'), '100');
      return new Response(oversize, { status: 200 });
    }
    if (parsed.hostname === 'api.openai.com') {
      modelCalls++;
      if (modelCalls === 2) {
        const outputs = JSON.parse(options.body).input.filter(item => item.type === 'function_call_output');
        assert.equal(outputs.length, 1);
        const payload = JSON.parse(outputs[0].output);
        assert.equal(payload.ok, false);
        assert.match(payload.error, /safety budget/);
        assert.ok(!JSON.stringify(outputs).includes('TOPSECRET'));
      }
      return new Response(JSON.stringify(modelCalls === 1 ? {
        id: 'large', status: 'completed', output: [{
          type: 'function_call', call_id: 'large-notes', name: 'notes.search',
          arguments: JSON.stringify({ query: 'research' }),
        }],
      } : { id: 'large-final', status: 'completed',
        output: [{ content: [{ type: 'output_text', text: 'Search unavailable due to size limit.' }] }] }), { status: 200 });
    }
    throw new Error('Unexpected URL ' + parsed.href);
  };
  try {
    const response = responseMock();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-access-token' },
      body: { prompt: 'Search my research notes.', enable_project_tools: true } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.actions[0].status, 'failed');
    assert.equal(modelCalls, 2);
  } finally { globalThis.fetch = previousFetch; }
});
