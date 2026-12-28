import test from 'node:test';
import assert from 'node:assert/strict';
import { requestEyraAiProvider, resolveEyraAiProvider } from '../server/eyra-ai-provider.mjs';
import { structuredResponse } from '../server/research/openai.mjs';

const env = { EYRA_AI_PROVIDER: 'ollama' };
const localStream = body => requestEyraAiProvider({
  env, requestBody: { stream: true }, providerRequest: {},
  fetcher: async () => new Response(body),
});

test('local inference rejects hosted, invalid or remote configuration without a request', async () => {
  for (const settings of [{ VERCEL_ENV: 'preview' }, { VERCEL_ENV: 'production' },
    ...['https://example.test', 'http://user@localhost', 'bad', 'http://localhost?q=value'].map(OLLAMA_BASE_URL => ({ OLLAMA_BASE_URL }))]) {
    const config = { ...env, ...settings };
    assert.equal(resolveEyraAiProvider(config).configured, false);
    await assert.rejects(requestEyraAiProvider({ env: config, providerRequest: {}, requestBody: {},
      fetcher: () => assert.fail('Unexpected provider request') }), /OLLAMA_BASE_URL_INVALID/);
  }
});

test('Ollama preserves tool proposals and final NDJSON without a newline', async () => {
  const result = await localStream(JSON.stringify({ message: { tool_calls: [
    { id: 'one', function: { name: 'read_project', arguments: { id: 'fixture' } } },
  ] }, done: true }));
  const event = JSON.parse((await new Response(result.body).text()).slice(6));
  assert.equal(event.type, 'response.completed');
  assert.deepEqual(event.response.output, [{ type: 'function_call', call_id: 'one',
    name: 'read_project', arguments: '{"id":"fixture"}' }]);
});

test('invalid, oversized or interrupted Ollama output cannot become a completed answer', async () => {
  for (const input of ['private raw error', 'a'.repeat(2097153), '{"done":false}']) {
    const result = await localStream(input);
    await assert.rejects(new Response(result.body).text(), /OLLAMA_STREAM_(INVALID|LIMIT|INCOMPLETE)/);
  }
});

test('stream consumer cancellation releases the local provider', async () => {
  let cancelled = false;
  const result = await localStream(new ReadableStream({
    start(c) { c.enqueue(new TextEncoder().encode('{"message":{"content":"first"}}\n')); },
    cancel() { cancelled = true; },
  }));
  const reader = result.body.getReader();
  await reader.read();
  await reader.cancel();
  assert.ok(cancelled);
});

test('structured research uses explicit local inference with schema and bounded generation', async t => {
  const old = process.env;
  process.env = { ...env };
  t.after(() => { process.env = old; });
  const result = await structuredResponse({ schema: { type: 'object' }, input: 'fixture', maxOutputTokens: 9000,
    fetcher: async (url, options) => {
      assert.equal(url, 'http://localhost:11434/api/chat');
      assert.equal(options.redirect, 'error');
      const body = JSON.parse(options.body);
      assert.equal(body.options.num_predict, 4096);
      assert.deepEqual(body.format, { type: 'object' });
      return Response.json({ done: true, message: { content: '{"answer":"uncertain"}' } });
    } });
  assert.deepEqual(result, { answer: 'uncertain' });
});

test('structured research keeps the explicitly selected Gateway across both resolver calls', async t => {
  const prior = process.env;
  process.env = { EYRA_AI_PROVIDER: 'gateway', VERCEL: '1' };
  t.after(() => { process.env = prior; });
  let calls = 0;
  const result = await structuredResponse({
    requestHeaders: { 'x-vercel-oidc-token': 'synthetic-runtime-token' },
    schema: { type: 'object' }, input: 'fixture',
    fetcher: async (url, options) => {
      calls++;
      assert.equal(url, 'https://ai-gateway.vercel.sh/v1/responses');
      assert.equal(options.headers.authorization, 'Bearer synthetic-runtime-token');
      return Response.json({ output_text: '{"confidence":"unknown"}' });
    },
  });
  assert.equal(calls, 1);
  assert.deepEqual(result, { confidence: 'unknown' });
});
