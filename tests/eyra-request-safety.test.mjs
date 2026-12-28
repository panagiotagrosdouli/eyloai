import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/eyra.js';

const previousSupabaseUrl = process.env.VITE_SUPABASE_URL;
const previousSupabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;
const previousProvider = process.env.EYRA_AI_PROVIDER;
process.env.VITE_SUPABASE_URL = 'https://eylo-test.supabase.co';
process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_disposable_test';
process.env.EYRA_AI_PROVIDER = 'openai';
after(() => {
  if (previousSupabaseUrl === undefined) delete process.env.VITE_SUPABASE_URL;
  else process.env.VITE_SUPABASE_URL = previousSupabaseUrl;
  if (previousSupabaseKey === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
  else process.env.SUPABASE_PUBLISHABLE_KEY = previousSupabaseKey;
  if (previousProvider === undefined) delete process.env.EYRA_AI_PROVIDER;
  else process.env.EYRA_AI_PROVIDER = previousProvider;
});

function responseMock() {
  return {
    statusCode: 200, headers: {}, payload: null,
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; return this; },
    json(payload) { this.payload = payload; return this; },
  };
}

test('EYRA does not silently truncate oversized research instructions', async () => {
  const prevFetch = globalThis.fetch;
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'sk-test-placeholder-only';
  globalThis.fetch = async (url) => {
    if (String(url).endsWith('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'test-researcher' }), { status: 200 });
    }
    throw new Error('An oversized prompt must not reach OpenAI or another service');
  };
  try {
    const response = responseMock();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer example-test-token' },
      body: { prompt: 'a'.repeat(25_000) },
    }, response);
    assert.equal(response.statusCode, 413);
    assert.equal(response.payload.code, 'PROMPT_TOO_LONG');
    assert.equal(response.headers['cache-control'], 'private, no-store');
  } finally {
    globalThis.fetch = prevFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  }
});

test('unauthenticated EYRA errors are explicitly private and uncached', async () => {
  const response = responseMock();
  await handler({ method: 'POST', headers: {}, body: { prompt: 'Research this' } }, response);
  assert.equal(response.statusCode, 401);
  assert.equal(response.headers['cache-control'], 'private, no-store');
});

test('EYRA rejects a partial OpenAI generation even when it contains text', async () => {
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.OPENAI_API_KEY;
  const previousServerKey = process.env.SUPABASE_SECRET_KEY;
  process.env.OPENAI_API_KEY = 'sk-test-placeholder-only';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_key';
  globalThis.fetch = async (url) => {
    const address = String(url);
    if (address.endsWith('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'test-researcher' }), { status: 200 });
    }
    if (address.endsWith('/rest/v1/rpc/reserve_eyra_usage')) {
      return new Response(JSON.stringify([{ allowed: true, used: 1 }]), { status: 200 });
    }
    if (address.endsWith('/rest/v1/rpc/release_eyra_usage')) {
      return new Response('true', { status: 200 });
    }
    if (address === 'https://api.openai.com/v1/responses') {
      return new Response(JSON.stringify({
        id: 'resp_incomplete',
        status: 'incomplete',
        incomplete_details: { reason: 'max_output_tokens' },
        output: [{ content: [{ type: 'output_text', text: 'Partial report' }] }],
      }), { status: 200 });
    }
    throw new Error('Unexpected test request: ' + address);
  };
  try {
    const response = responseMock();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer example-test-token' },
      body: { prompt: 'Analyze this saved research topic' },
    }, response);
    assert.equal(response.statusCode, 502);
    assert.equal(response.payload.code, 'EYRA_INCOMPLETE');
    assert.equal(response.headers['cache-control'], 'private, no-store');
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
    if (previousServerKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousServerKey;
  }
});

test('EYRA records a failed quota refund when rollback RPC returns HTTP error', async () => {
  const source = (await import('node:fs')).readFileSync(
    new URL('../server/eyra-usage-boundary.mjs', import.meta.url), 'utf8',
  );
  assert.match(source, /const rollback = await fetch\(/);
  assert.match(source, /if \(!rollback\.ok\)/);
  assert.match(source, /EYRA usage rollback was rejected/);
});

test('quota rollback errors include action ID for operator reconciliation', async () => {
  const source = (await import('node:fs')).readFileSync(
    new URL('../server/eyra-usage-boundary.mjs', import.meta.url), 'utf8',
  );
  assert.match(source, /EYRA usage rollback was rejected'[\s\S]*?actionId: reservation\.actionId/);
  assert.match(source, /EYRA usage rollback failed', \{ actionId: reservation\.actionId \}/);
});

test('EYRA rejects malformed prompts and schemas before making an AI request', async () => {
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'sk-test-placeholder-only';
  let aiCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'test-researcher' }), { status: 200 });
    }
    aiCalls += 1;
    throw new Error('Malformed input must not use AI');
  };
  try {
    for (const [body, code] of [
      [{ prompt: { query: 'hello' } }, 'INVALID_PROMPT'],
      [{ prompt: ['hello'] }, 'INVALID_PROMPT'],
      [{ prompt: 'Research this', response_json_schema: ['invalid'] }, 'INVALID_SCHEMA'],
      [{ prompt: 'Research this', response_json_schema: 'invalid' }, 'INVALID_SCHEMA'],
    ]) {
      const response = responseMock();
      await handler({ method: 'POST', headers: { authorization: 'Bearer example-test-token' }, body }, response);
      assert.equal(response.statusCode, 400);
      assert.equal(response.payload.code, code);
      assert.equal(response.headers['cache-control'], 'private, no-store');
    }
    assert.equal(aiCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  }
});

test('EYRA reports invalid nested response schemas as 400 before reserving quota', async () => {
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'sk-test-placeholder-only';
  let externalCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).endsWith('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'test-researcher' }), { status: 200 });
    }
    externalCalls += 1;
    throw new Error('Invalid schema must not call AI or billing RPC');
  };
  try {
    const response = responseMock();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer example-test-token' },
      body: { prompt: 'Analyze this', response_json_schema: { type: 'object', properties: { bad: null } } },
    }, response);
    assert.equal(response.statusCode, 400);
    assert.equal(response.payload.code, 'INVALID_SCHEMA');
    assert.equal(externalCalls, 0);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
  }
});
