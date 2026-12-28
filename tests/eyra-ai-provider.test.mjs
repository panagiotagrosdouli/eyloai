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
