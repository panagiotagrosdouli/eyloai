import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectOpenAiLimit, describeProviderRefusal, outputText, outputRefusal, normalizeEyraSchema, waitForProviderRetry, providerRetryWindow } from '../server/eyra-provider-contract.mjs';

test('provider retry delay stops on cancellation and rejects ambiguous or exhausted limits', async () => {
  const controller = new AbortController();
  const details = { rateLimited: true, retryAfter: 2 };
  for (const change of [{ rateLimited: false }, { quotaExhausted: true }, { retryAfter: 3 }, { retryAfter: null }]) {
    assert.equal(await waitForProviderRetry({ ...details, ...change }, controller.signal), false);
  }
  const pending = waitForProviderRetry(details, controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});

test('provider quota detection uses machine-readable fields, never free text', async () => {
  const quota = await inspectOpenAiLimit(new Response(JSON.stringify({
    error: { code: 'insufficient_quota', message: 'private prompt content should remain private' },
  }), { status: 429, headers: { 'retry-after': '420' } }));
  assert.deepEqual(quota, { quotaExhausted: true, rateLimited: false, failureClass: 'quota_exhausted', retryAfter: 300 });
  const transient = await inspectOpenAiLimit(new Response(JSON.stringify({
    error: { code: 'rate_limit_exceeded', message: 'private details' },
  }), { status: 429, headers: { 'retry-after': 'invalid' } }));
  assert.deepEqual(transient, { quotaExhausted: false, rateLimited: true, failureClass: 'rate_limited', retryAfter: null });
  const mixedSignals = await inspectOpenAiLimit(new Response(JSON.stringify({
    error: { code: 'rate_limit_exceeded', type: 'insufficient_quota' },
  }), { status: 429, headers: { 'retry-after': '1' } }));
  assert.deepEqual(mixedSignals, { quotaExhausted: true, rateLimited: false, failureClass: 'quota_exhausted', retryAfter: 1 });
  const typeOnly = await inspectOpenAiLimit(new Response(JSON.stringify({
    error: { type: 'billing_hard_limit_reached' },
  }), { status: 429 }));
  assert.deepEqual(typeOnly, { quotaExhausted: true, rateLimited: false, failureClass: 'quota_exhausted', retryAfter: null });
  const bad = await inspectOpenAiLimit(new Response('invalid', { status: 429 }));
  assert.equal(bad.quotaExhausted, false);
  assert.equal(bad.rateLimited, false);
  assert.equal(bad.failureClass, 'unclassified_429');
});

test('extracts only output text and explicit refusal', () => {
  const result = { output: [
    { content: [{ type: 'output_text', text: 'first' }, { type: 'other', text: 'ignore' }] },
    { content: [{ type: 'output_text', text: 'second' }, { type: 'refusal', refusal: 'No.' }] },
  ] };
  assert.equal(outputText(result), 'first\nsecond');
  assert.equal(outputRefusal(result), 'No.');
  assert.equal(outputText({ output: [] }), '');
});

test('ignores malformed provider output envelopes and non-text content', () => {
  const malformed = [
    null,
    {},
    { output: null },
    { output: 'not an array' },
    { output: [null, {}, { content: 'not an array' }] },
  ];
  for (const payload of malformed) {
    assert.equal(outputText(payload), '');
    assert.equal(outputRefusal(payload), undefined);
  }

  const mixed = {
    output: [
      null,
      { content: [
        null,
        { type: 'output_text', text: { unsafe: 'object' } },
        { type: 'output_text', text: 'Verified text' },
        { type: 'refusal', refusal: 404 },
      ] },
      { content: [{ type: 'refusal', refusal: 'Cannot comply.' }] },
    ],
  };
  assert.equal(outputText(mixed), 'Verified text');
  assert.equal(outputRefusal(mixed), 'Cannot comply.');
});

test('normalizes nested strict response schema with all object fields required', () => {
  const schema = normalizeEyraSchema({
    type: 'object', properties: {
      topic: { type: 'string' },
      evidence: { type: 'array', items: { type: 'object', properties: { doi: { type: 'string' } } } },
    },
  });
  assert.deepEqual(schema.required, ['topic', 'evidence']);
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.properties.evidence.items.required, ['doi']);
  assert.throws(() => normalizeEyraSchema(null), /Invalid response schema/);
  for (const properties of [[], 'not-an-object', null, 42]) {
    assert.throws(() => normalizeEyraSchema({ type: 'object', properties }), /Invalid response schema properties/);
  }
  assert.throws(
    () => normalizeEyraSchema({ type: 'array', properties: { value: { type: 'string' } } }),
    /properties require object type/
  );
  assert.throws(
    () => normalizeEyraSchema({ type: 'object', items: { type: 'string' } }),
    /items require array type/
  );
  assert.throws(
    () => normalizeEyraSchema({ properties: {}, items: { type: 'string' } }),
    /both items and properties/
  );
  let nested = { type: 'string' };
  for (let i = 0; i < 10; i++) nested = { type: 'array', items: nested };
  assert.throws(() => normalizeEyraSchema(nested), /too deeply nested/);
});

test('malformed provider envelopes do not throw or coerce non-text content', () => {
  for (const response of [null, undefined, {}, {output: 42}, {output: [null, {content: 'invalid'}]}]) {
    assert.equal(outputText(response), '');
    assert.equal(outputRefusal(response), undefined);
  }
  const response = { output: [null, {content: [null,
    {type: 'output_text', text: {invalid: true}},
    {type: 'output_text', text: 'Valid text'},
    {type: 'refusal', refusal: 42},
    {type: 'refusal', refusal: 'Cannot comply.'}
  ]}] };
  assert.equal(outputText(response), 'Valid text');
  assert.equal(outputRefusal(response), 'Cannot comply.');
});

test('rejects malformed and contradictory response schema structure', () => {
  for (const properties of [null, [], 42, 'invalid']) {
    assert.throws(() => normalizeEyraSchema({type: 'object', properties}), /Invalid response schema properties/);
  }
  for (const items of [null, [], 42, 'invalid', false]) {
    assert.throws(() => normalizeEyraSchema({type: 'array', items}), /Invalid response schema items/);
  }
  assert.throws(() => normalizeEyraSchema({type: 'array', properties: {value: {type: 'string'}}}), /properties require object type/);
  assert.throws(() => normalizeEyraSchema({type: 'object', items: {type: 'string'}}), /items require array type/);
  assert.throws(() => normalizeEyraSchema({properties: {}, items: {type: 'string'}}), /both items and properties/);
  assert.throws(() => normalizeEyraSchema({type: 'object', properties: {nested: {type: 'array', items: null}}}), /Invalid response schema items/);
});

test('rejects schema constraints that would otherwise be silently discarded or weakened', () => {
  assert.throws(() => normalizeEyraSchema({ type: 'string', pattern: '^[A-Z]+$' }), /Unsupported response schema keyword: pattern/);
  assert.throws(() => normalizeEyraSchema({ type: 'custom' }), /Invalid response schema type/);
  assert.throws(() => normalizeEyraSchema({ type: 42 }), /Invalid response schema type/);
  assert.throws(() => normalizeEyraSchema({}), /Response schema type is required/);
  assert.throws(() => normalizeEyraSchema({ type: 'object', properties: { title: { type: 'string' } }, required: [] }), /require every declared property/);
  assert.throws(() => normalizeEyraSchema({ type: 'object', properties: {}, additionalProperties: true }), /additional properties must be disabled/);
  assert.throws(() => normalizeEyraSchema({ type: 'string', additionalProperties: false }), /additional properties must be disabled on objects/);
  assert.throws(() => normalizeEyraSchema({ type: 'array', items: { type: 'string' }, required: [] }), /required fields need declared object properties/);
  assert.throws(() => normalizeEyraSchema({ type: 'string', enum: [] }), /Invalid response schema enum/);
  assert.throws(() => normalizeEyraSchema({ type: 'string', enum: ['valid', 3] }), /enum values must match/);
  assert.throws(() => normalizeEyraSchema({ type: 'string', minLength: -1 }), /Invalid response schema minLength/);
  assert.throws(() => normalizeEyraSchema({ type: 'array', minItems: 5, maxItems: 2, items: { type: 'string' } }), /minItems cannot exceed maxItems/);
  assert.throws(() => normalizeEyraSchema({ type: 'number', minimum: 10, maximum: 2 }), /minimum cannot exceed maximum/);

  assert.deepEqual(normalizeEyraSchema({
    type: 'object',
    properties: { title: { type: 'string', minLength: 1, maxLength: 100 } },
    required: ['title'],
    additionalProperties: false,
  }), {
    type: 'object',
    properties: { title: { type: 'string', minLength: 1, maxLength: 100 } },
    required: ['title'],
    additionalProperties: false,
  });
});

test('a rate-only provider limit is reported as a wait, not as an unknown limit', async () => {
  const limit = (body, headers = {}) => new Response(JSON.stringify(body), { status: 429, headers });
  const plain = await inspectOpenAiLimit(limit({ message: 'Too many requests' }), { rateLimitOnly: true });
  assert.deepEqual(plain, { quotaExhausted: false, rateLimited: true, failureClass: 'rate_limited', retryAfter: 60 });
  assert.equal((await inspectOpenAiLimit(limit({}, { 'retry-after': '12' }), { rateLimitOnly: true })).retryAfter, 12);
  assert.equal((await inspectOpenAiLimit(limit({}))).failureClass, 'unclassified_429');
});

test('only a per-minute limit may wait long, and never past the function limit', () => {
  assert.equal(providerRetryWindow(false, 0), 2);
  assert.equal(providerRetryWindow(true, 0), 60);
  assert.equal(providerRetryWindow(true, 170_000), 30);
  assert.equal(providerRetryWindow(true, 290_000), 2);
});

test('a refused request is logged by code and field only, never by message', async () => {
  const reply = body => new Response(JSON.stringify(body), { status: 400 });
  assert.deepEqual(await describeProviderRefusal(reply({ error: { code: 'invalid_json_schema', param: 'text.format.schema', message: 'private words' } })),
    { code: 'invalid_json_schema', param: 'text.format.schema' });
  assert.deepEqual(await describeProviderRefusal(reply({ error: { type: 'invalid_request_error', code: null, param: 'My private question?' } })),
    { code: 'invalid_request_error', param: null });
  assert.deepEqual(await describeProviderRefusal(new Response('<html>', { status: 400 })), { code: null, param: null });
});

test('screens wait longer for EYRA than the server waits for its provider limit', async () => {
  const { EYRA_REPLY_TIMEOUT_MS } = await import('../src/lib/eyra-reply-timeout.mjs');
  assert.ok(EYRA_REPLY_TIMEOUT_MS >= providerRetryWindow(true, 0) * 1000 + 30_000);
});
