import test from 'node:test';
import assert from 'node:assert/strict';
import { requestEyraAiProvider } from '../server/eyra-ai-provider.mjs';

const env = { EYRA_AI_PROVIDER: 'gateway', GROQ_API_KEY: 'test-key' };
const ask = replies => {
  const calls = [];
  const fetcher = async url => { calls.push(url); return replies[calls.length - 1](); };
  return requestEyraAiProvider({ providerRequest: { method: 'POST', headers: {} }, requestBody: { input: 'x' }, env, fetcher })
    .then(response => ({ response, calls }));
};
const failure = (status, code) => () => new Response(JSON.stringify({ error: { code, message: 'private question' } }), { status });
const success = () => new Response('{}', { status: 200 });

test('an unusable model answer is asked for once more, and only once', async t => {
  const logged = [];
  t.mock.method(console, 'warn', (...args) => logged.push(JSON.stringify(args)));
  const fixed = await ask([failure(400, 'tool_use_failed'), success]);
  assert.equal(fixed.response.status, 200);
  assert.equal(fixed.calls.length, 2);
  const again = await ask([failure(400, 'json_validate_failed'), failure(400, 'json_validate_failed')]);
  assert.equal(again.response.status, 400);
  assert.equal(again.calls.length, 2);
  assert.ok(!logged.join().includes('private question'));
});

test('a request the provider refuses for another reason is not repeated and stays readable', async t => {
  t.mock.method(console, 'warn', () => {});
  const { response, calls } = await ask([failure(400, 'context_length_exceeded')]);
  assert.equal(calls.length, 1);
  assert.equal((await response.json()).error.code, 'context_length_exceeded');
});
