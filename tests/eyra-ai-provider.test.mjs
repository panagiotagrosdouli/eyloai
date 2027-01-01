import test from 'node:test';
import assert from 'node:assert/strict';
import { requestEyraAiProvider, resolveEyraAiProvider } from '../server/eyra-ai-provider.mjs';

test('EYRA AI provider defaults to none and never infers a provider from a key', () => {
  assert.deepEqual(resolveEyraAiProvider({}), { provider: 'none' });
  assert.deepEqual(resolveEyraAiProvider({ OPENAI_API_KEY: 'secret' }), { provider: 'none' });
  assert.deepEqual(resolveEyraAiProvider({ AI_GATEWAY_API_KEY: 'secret' }), { provider: 'none' });
});

test('AI Gateway is selected when its server key is configured', () => {
  assert.deepEqual(resolveEyraAiProvider({ EYRA_AI_PROVIDER: 'gateway', AI_GATEWAY_API_KEY: 'secret' }), {
    provider: 'gateway',
    apiKey: 'secret',
    configured: true,
    baseUrl: 'https://ai-gateway.vercel.sh/v1',
    model: 'vercel/auto',
    publicOrMetered: true,
  });
  assert.deepEqual(resolveEyraAiProvider({
    EYRA_AI_PROVIDER: 'gateway',
    AI_GATEWAY_API_KEY: 'secret',
    AI_GATEWAY_MODEL: 'google/gemini-2.5-flash-lite',
  }), {
    provider: 'gateway',
    apiKey: 'secret',
    configured: true,
    baseUrl: 'https://ai-gateway.vercel.sh/v1',
    model: 'google/gemini-2.5-flash-lite',
    publicOrMetered: true,
  });
});

test('Vercel OIDC authenticates an explicitly selected AI Gateway', () => {
  assert.deepEqual(resolveEyraAiProvider({ VERCEL_OIDC_TOKEN: 'oidc-token' }), {
    provider: 'none',
  });
  assert.equal(resolveEyraAiProvider({
    EYRA_AI_PROVIDER: 'gateway',
    AI_GATEWAY_API_KEY: '  ',
    VERCEL_OIDC_TOKEN: 'oidc-token',
  }).apiKey, 'oidc-token');
  assert.equal(resolveEyraAiProvider(
    { EYRA_AI_PROVIDER: 'gateway', VERCEL: '1' },
    { requestHeaders: { 'x-vercel-oidc-token': 'runtime-oidc-token' } },
  ).apiKey, 'runtime-oidc-token');
  assert.deepEqual(resolveEyraAiProvider(
    { EYRA_AI_PROVIDER: 'gateway' },
    { requestHeaders: { 'x-vercel-oidc-token': 'spoofed-local-token' } },
  ), { provider: 'gateway', configured: false, publicOrMetered: true });
});

test('Explicit Gateway selection fails closed without a key', () => {
  assert.deepEqual(resolveEyraAiProvider({ EYRA_AI_PROVIDER: 'gateway' }), {
    provider: 'gateway',
    configured: false,
    publicOrMetered: true,
  });
});

test('explicit OpenAI selection requires a key and remains public/metered', () => {
  assert.deepEqual(resolveEyraAiProvider({ EYRA_AI_PROVIDER: 'openai' }), {
    provider: 'openai',
    configured: false,
    publicOrMetered: true,
  });
  assert.equal(resolveEyraAiProvider({
    EYRA_AI_PROVIDER: 'openai',
    OPENAI_API_KEY: 'secret',
  }).configured, true);
});

test('Ollama is local-only and does not fall back to OpenAI', () => {
  const provider = resolveEyraAiProvider({
    EYRA_AI_PROVIDER: 'ollama',
    OLLAMA_BASE_URL: 'http://localhost:11434',
    OLLAMA_MODEL: 'qwen2.5',
    OPENAI_API_KEY: 'must-not-be-used',
  });
  assert.deepEqual(provider, {
    provider: 'ollama',
    configured: true,
    baseUrl: 'http://localhost:11434',
    model: 'qwen2.5',
    publicOrMetered: false,
  });
});

test('unknown provider selection fails closed', () => {
  assert.deepEqual(resolveEyraAiProvider({ EYRA_AI_PROVIDER: 'unknown' }), { provider: 'invalid' });
});

test('explicit Ollama streaming is normalized to the EYRA Responses SSE contract', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'http://localhost:11434/api/chat');
    assert.equal(JSON.parse(options.body).stream, true);
    return new Response([
      JSON.stringify({ model: 'qwen2.5', message: { content: 'Local ' }, done: false }),
      JSON.stringify({ model: 'qwen2.5', message: { content: 'answer.' }, done: true }),
      '',
    ].join('\n'));
  };
  try {
    const response = await requestEyraAiProvider({
      env: { EYRA_AI_PROVIDER: 'ollama', OLLAMA_BASE_URL: 'http://localhost:11434', OLLAMA_MODEL: 'qwen2.5' },
      requestBody: { stream: true, input: 'Explain locally.' },
      providerRequest: { signal: AbortSignal.timeout(1000) },
    });
    const text = await new Response(response.body).text();
    assert.match(text, /response\.output_text\.delta/);
    assert.match(text, /Local answer\./);
    assert.match(text, /response\.completed/);
  } finally { globalThis.fetch = previousFetch; }
});

test('a custom gateway never receives the Vercel deployment credential', async () => {
  const resolve = resolveEyraAiProvider;
  const env = { EYRA_AI_PROVIDER: 'gateway', VERCEL: '1', VERCEL_OIDC_TOKEN: 'oidc', AI_GATEWAY_BASE_URL: 'https://api.groq.com/openai/v1' };
  const requestHeaders = { 'x-vercel-oidc-token': 'oidc' };
  assert.equal(resolve(env, { requestHeaders }).configured, false);
  assert.equal(resolve({ ...env, AI_GATEWAY_API_KEY: 'fixture', AI_GATEWAY_BASE_URL: 'http://api.groq.com/openai/v1' }).configured, false);
  assert.equal(resolve({ ...env, AI_GATEWAY_BASE_URL: '' }, { requestHeaders }).apiKey, 'oidc');
});

test('Groq requests omit unsupported fields and stay inside the free token budget', async () => {
  const send = requestEyraAiProvider;
  const requestBody = {
    model: 'openai/gpt-oss-120b', store: false, max_output_tokens: 4096, stream: true,
    input: [{ role: 'user', content: 'Hi' }, { type: 'reasoning', id: 'r1' }, { type: 'function_call', call_id: 'c1', name: 'project_list', arguments: '{}' }],
  };
  const calls = [];
  const fetcher = async (url, options) => { calls.push([url, options]); return new Response('{}'); };
  const env = { EYRA_AI_PROVIDER: 'gateway', AI_GATEWAY_API_KEY: 'fixture' };
  const providerRequest = { method: 'POST', body: JSON.stringify(requestBody) };
  await send({ env: { ...env, AI_GATEWAY_BASE_URL: 'https://api.groq.com/openai/v1/' }, requestBody, providerRequest, fetcher });
  await send({ env, requestBody, providerRequest, fetcher });
  assert.equal(calls[0][0], 'https://api.groq.com/openai/v1/responses');
  const sent = JSON.parse(calls[0][1].body);
  assert.equal('store' in sent, false);
  assert.equal(sent.max_output_tokens, 3000);
  assert.equal(sent.stream, true);
  assert.deepEqual(sent.reasoning, { effort: 'low' });
  assert.deepEqual(sent.input.map(item => item.type || item.role), ['user', 'function_call']);
  assert.equal(calls[1][1], providerRequest);
});

test('OVHcloud keyless access sends no credential and uses its tool history format', async () => {
  const env = {
    EYRA_AI_PROVIDER: 'gateway', AI_GATEWAY_MODEL: 'gpt-oss-120b', VERCEL_OIDC_TOKEN: 'oidc',
    AI_GATEWAY_BASE_URL: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
  };
  const provider = resolveEyraAiProvider(env);
  assert.equal(provider.configured, true);
  assert.equal(provider.apiKey, 'anonymous');
  const requestBody = { model: provider.model, store: false, input: [
    { role: 'user', content: 'My projects?' }, { type: 'reasoning', id: 'r1' },
    { type: 'function_call', call_id: 'c1', name: 'project_list', arguments: '{}' },
    { type: 'function_call', call_id: 'c2', name: 'notes_list', arguments: '{}' },
    { type: 'function_call_output', call_id: 'c1', output: '[]' },
    { type: 'function_call_output', call_id: 'c2', output: '[1]' },
  ] };
  const calls = [];
  const fetcher = async (url, options) => { calls.push([url, options]); return new Response('{}'); };
  const send = key => requestEyraAiProvider({ env: { ...env, AI_GATEWAY_API_KEY: key }, requestBody, fetcher,
    providerRequest: { method: 'POST', headers: { authorization: `Bearer ${key || 'anonymous'}`, 'content-type': 'application/json' }, body: '{}' } });
  await send('');
  await send('fixture');
  assert.deepEqual(calls[0][1].headers, { 'content-type': 'application/json' });
  assert.equal(calls[1][1].headers.authorization, 'Bearer fixture');
  const sent = JSON.parse(calls[0][1].body);
  assert.equal(sent.store, false);
  assert.deepEqual(sent.input, [
    { type: 'message', role: 'user', content: 'My projects?' },
    { type: 'message', role: 'assistant', tool_calls: [
      { id: 'c1', type: 'function', function: { name: 'project_list', arguments: '{}' } },
      { id: 'c2', type: 'function', function: { name: 'notes_list', arguments: '{}' } },
    ] },
    { type: 'message', role: 'tool', tool_call_id: 'c1', name: 'project_list', content: '[]' },
    { type: 'message', role: 'tool', tool_call_id: 'c2', name: 'notes_list', content: '[1]' },
  ]);
});

test('only OVHcloud limits are treated as rate limits without a quota', async () => {
  const { providerLimitsAreRateOnly } = await import('../server/eyra-ai-provider.mjs');
  const gateway = baseUrl => ({ provider: 'gateway', baseUrl });
  assert.equal(providerLimitsAreRateOnly(gateway('https://oai.endpoints.kepler.ai.cloud.ovh.net/v1')), true);
  assert.equal(providerLimitsAreRateOnly(gateway('https://api.groq.com/openai/v1')), false);
  assert.equal(providerLimitsAreRateOnly({ provider: 'openai' }), false);
});

test('a Groq key alone selects Groq over the configured keyless gateway', () => {
  const env = {
    EYRA_AI_PROVIDER: 'gateway', GROQ_API_KEY: ' groq-fixture ',
    AI_GATEWAY_BASE_URL: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1', AI_GATEWAY_MODEL: 'gpt-oss-120b',
  };
  const provider = resolveEyraAiProvider(env);
  assert.equal(provider.baseUrl, 'https://api.groq.com/openai/v1');
  assert.equal(provider.model, 'openai/gpt-oss-120b');
  assert.equal(provider.apiKey, 'groq-fixture');
  assert.match(resolveEyraAiProvider({ ...env, GROQ_API_KEY: ' ' }).baseUrl, /ovh\.net/);
  assert.deepEqual(resolveEyraAiProvider({ GROQ_API_KEY: 'groq-fixture' }), { provider: 'none' });
});
