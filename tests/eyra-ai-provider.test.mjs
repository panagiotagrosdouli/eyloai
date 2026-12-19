import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEyraAiProvider } from '../server/eyra-ai-provider.mjs';

test('EYRA AI provider defaults to none; legacy configured OpenAI key remains opt-in', () => {
  assert.deepEqual(resolveEyraAiProvider({}), { provider: 'none' });
  assert.equal(resolveEyraAiProvider({ OPENAI_API_KEY: 'secret' }).provider, 'openai');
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
