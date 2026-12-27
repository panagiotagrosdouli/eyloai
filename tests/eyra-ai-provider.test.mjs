import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEyraAiProvider } from '../server/eyra-ai-provider.mjs';

test('EYRA AI provider defaults to none; legacy configured OpenAI key remains opt-in', () => {
  assert.deepEqual(resolveEyraAiProvider({}), { provider: 'none' });
  assert.equal(resolveEyraAiProvider({ OPENAI_API_KEY: 'secret' }).provider, 'openai');
});

test('AI Gateway is selected when its server key is configured', () => {
  assert.deepEqual(resolveEyraAiProvider({ AI_GATEWAY_API_KEY: 'secret' }), {
    provider: 'gateway',
    apiKey: 'secret',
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
    baseUrl: 'https://ai-gateway.vercel.sh/v1',
    model: 'google/gemini-2.5-flash-lite',
    publicOrMetered: true,
  });
});

test('Vercel OIDC authenticates AI Gateway when no manually managed key exists', () => {
  assert.deepEqual(resolveEyraAiProvider({ VERCEL_OIDC_TOKEN: 'oidc-token' }), {
    provider: 'gateway',
    apiKey: 'oidc-token',
    baseUrl: 'https://ai-gateway.vercel.sh/v1',
    model: 'vercel/auto',
    publicOrMetered: true,
  });
  assert.equal(resolveEyraAiProvider({
    AI_GATEWAY_API_KEY: '  ',
    VERCEL_OIDC_TOKEN: 'oidc-token',
  }).apiKey, 'oidc-token');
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
  }).publicOrMetered, true);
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
    baseUrl: 'http://localhost:11434',
    model: 'qwen2.5',
    publicOrMetered: false,
  });
});

test('unknown provider selection fails closed', () => {
  assert.deepEqual(resolveEyraAiProvider({ EYRA_AI_PROVIDER: 'unknown' }), { provider: 'invalid' });
});
