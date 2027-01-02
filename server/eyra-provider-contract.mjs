import { setTimeout as delay } from 'node:timers/promises';

const PER_MINUTE_LIMIT_SECONDS = 60;
// Waiting stops early enough for one more 60-second request to finish inside
// the 300-second function limit.
const LATEST_RETRY_START_MS = 200_000;

/** How long one retry may wait. Only a per-minute limit is worth a long wait. */
export function providerRetryWindow(rateLimitOnly, elapsedMs) {
  if (!rateLimitOnly) return 2;
  const remaining = Math.floor((LATEST_RETRY_START_MS - elapsedMs) / 1000);
  return Math.max(2, Math.min(PER_MINUTE_LIMIT_SECONDS, remaining));
}

export async function waitForProviderRetry(details, signal, maxSeconds = 2) {
  if (!details?.rateLimited || details.quotaExhausted || !Number.isInteger(details.retryAfter)
    || details.retryAfter < 0 || details.retryAfter > maxSeconds) return false;
  await delay(details.retryAfter * 1000, undefined, { signal });
  signal?.throwIfAborted();
  return true;
}

/**
 * OpenAI Responses boundary helpers. These functions operate on provider data,
 * which is untrusted. Never expose raw upstream error bodies to users or logs.
 */
export async function inspectOpenAiLimit(response, { rateLimitOnly = false } = {}) {
  let signals = [];
  try {
    const payload = await response.json();
    // Provider errors can supply both `code` and `type`. Either may carry
    // an exhausted-quota indicator; do not let a generic code mask it.
    signals = [payload?.error?.code, payload?.error?.type]
      .filter(value => typeof value === 'string')
      .map(value => value.slice(0, 80));
  } catch { /* Malformed provider errors are generic rate limits. */ }
  const quotaExhausted = signals.some(signal =>
    ['insufficient_quota', 'billing_hard_limit_reached', 'quota_exceeded'].includes(signal));
  const rateLimited = rateLimitOnly || signals.some(signal => signal === 'rate_limit_exceeded');
  const rawRetry = response.headers?.get?.('retry-after');
  const retryAfter = rawRetry !== null && rawRetry !== undefined && /^\d{1,4}$/.test(String(rawRetry))
    ? Math.min(300, Number(rawRetry)) : rateLimitOnly && !quotaExhausted ? PER_MINUTE_LIMIT_SECONDS : null;
  return {
    quotaExhausted,
    rateLimited: !quotaExhausted && rateLimited,
    failureClass: quotaExhausted ? 'quota_exhausted' : rateLimited ? 'rate_limited' : 'unclassified_429',
    retryAfter,
  };
}

/**
 * Why a provider refused a request, as two short identifiers that are safe to
 * log (for example invalid_json_schema and text.format.schema). The provider's
 * message is never returned because it can repeat what the person wrote.
 */
export async function describeProviderRefusal(response) {
  let error = null;
  try { error = (await response.json())?.error; } catch { /* Not JSON: nothing safe to log. */ }
  const identifier = value => typeof value === 'string' && /^[a-z][a-z0-9_.[\]]{0,79}$/.test(value) ? value : null;
  return { code: identifier(error?.code) || identifier(error?.type), param: identifier(error?.param) };
}

// Provider payloads are untrusted, including nested output/content shapes.
function responseContent(response) {
  return (Array.isArray(response?.output) ? response.output : [])
    .flatMap(item => Array.isArray(item?.content) ? item.content : []);
}

export function outputText(openAiResponse) {
  return responseContent(openAiResponse)
    .filter(item => item?.type === 'output_text' && typeof item.text === 'string')
    .map(item => item.text)
    .join('\n')
    .trim();
}

export function outputRefusal(openAiResponse) {
  return responseContent(openAiResponse)
    .find(item => item?.type === 'refusal' && typeof item.refusal === 'string')?.refusal;
}

const MAX_SCHEMA_DEPTH = 8;
const RESPONSE_SCHEMA_TYPES = new Set(['string', 'number', 'integer', 'boolean', 'null', 'object', 'array']);
const RESPONSE_SCHEMA_KEYS = new Set([
  'type', 'description', 'enum', 'minimum', 'maximum',
  'minLength', 'maxLength', 'minItems', 'maxItems',
  'properties', 'items', 'required', 'additionalProperties',
]);

/** Normalize client response schemas to the strict structural subset. */
export function normalizeEyraSchema(schema, depth = 0) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) {
    throw new Error('Invalid response schema.');
  }
  if (depth > MAX_SCHEMA_DEPTH) throw new Error('Response schema is too deeply nested.');
  const unsupported = Object.keys(schema).find(key => !RESPONSE_SCHEMA_KEYS.has(key));
  if (unsupported) throw new Error(`Unsupported response schema keyword: ${unsupported}.`);

  if (schema.type !== undefined && !RESPONSE_SCHEMA_TYPES.has(schema.type)) {
    throw new Error('Invalid response schema type.');
  }

  if (schema.properties !== undefined &&
      (!schema.properties || typeof schema.properties !== 'object' || Array.isArray(schema.properties))) {
    throw new Error('Invalid response schema properties.');
  }
  if (schema.items !== undefined && schema.properties !== undefined) {
    throw new Error('Response schema cannot declare both items and properties.');
  }
  if (schema.properties !== undefined && schema.type !== undefined && schema.type !== 'object') {
    throw new Error('Response schema properties require object type.');
  }
  if (schema.items !== undefined && schema.type !== undefined && schema.type !== 'array') {
    throw new Error('Response schema items require array type.');
  }
  if (schema.items !== undefined &&
      (!schema.items || typeof schema.items !== 'object' || Array.isArray(schema.items))) {
    throw new Error('Invalid response schema items.');
  }
  if (schema.description !== undefined &&
      (typeof schema.description !== 'string' || schema.description.length > 3000)) {
    throw new Error('Invalid response schema description.');
  }
  if (schema.required !== undefined && (!Array.isArray(schema.required)
      || schema.required.some(key => typeof key !== 'string')
      || new Set(schema.required).size !== schema.required.length)) {
    throw new Error('Invalid response schema required fields.');
  }
  const type = schema.type || (schema.properties !== undefined ? 'object' : schema.items !== undefined ? 'array' : undefined);
  if (!type) throw new Error('Response schema type is required.');
  if (schema.additionalProperties !== undefined &&
      (type !== 'object' || schema.additionalProperties !== false)) {
    throw new Error('Response schema additional properties must be disabled on objects.');
  }
  if (schema.required !== undefined && schema.properties === undefined) {
    throw new Error('Response schema required fields need declared object properties.');
  }
  if (schema.enum !== undefined) {
    if (!Array.isArray(schema.enum) || schema.enum.length === 0) throw new Error('Invalid response schema enum.');
    const validEnumValue = value => {
      if (type === 'string') return typeof value === 'string';
      if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
      if (type === 'integer') return Number.isSafeInteger(value);
      if (type === 'boolean') return typeof value === 'boolean';
      if (type === 'null') return value === null;
      return false;
    };
    if (!schema.enum.every(validEnumValue)) throw new Error('Response schema enum values must match their scalar type.');
  }

  for (const key of ['minimum', 'maximum']) {
    if (schema[key] !== undefined &&
        ((type !== 'number' && type !== 'integer') || typeof schema[key] !== 'number' || !Number.isFinite(schema[key]))) {
      throw new Error(`Invalid response schema ${key}.`);
    }
  }
  for (const key of ['minLength', 'maxLength', 'minItems', 'maxItems']) {
    if (schema[key] === undefined) continue;
    const appliesTo = key.endsWith('Length') ? type === 'string' : type === 'array';
    if (!appliesTo || !Number.isSafeInteger(schema[key]) || schema[key] < 0) {
      throw new Error(`Invalid response schema ${key}.`);
    }
  }
  if (schema.minimum !== undefined && schema.maximum !== undefined && schema.minimum > schema.maximum) {
    throw new Error('Response schema minimum cannot exceed maximum.');
  }
  if (schema.minLength !== undefined && schema.maxLength !== undefined && schema.minLength > schema.maxLength) {
    throw new Error('Response schema minLength cannot exceed maxLength.');
  }
  if (schema.minItems !== undefined && schema.maxItems !== undefined && schema.minItems > schema.maxItems) {
    throw new Error('Response schema minItems cannot exceed maxItems.');
  }
  if (schema.required !== undefined && schema.properties !== undefined) {
    const keys = Object.keys(schema.properties);
    if (schema.required.length !== keys.length || keys.some(key => !schema.required.includes(key))) {
      throw new Error('Strict response schemas must require every declared property.');
    }
  }

  const normalized = {};
  const scalarKeys = [
    'type', 'description', 'enum', 'minimum', 'maximum',
    'minLength', 'maxLength', 'minItems', 'maxItems',
  ];

  scalarKeys.forEach(key => {
    if (schema[key] !== undefined) normalized[key] = schema[key];
  });

  if (schema.properties || schema.type === 'object') {
    const properties = schema.properties || {};
    normalized.type = 'object';
    normalized.properties = Object.fromEntries(
      Object.entries(properties).map(([key, value]) => [key, normalizeEyraSchema(value, depth + 1)])
    );
    normalized.required = Object.keys(properties);
    normalized.additionalProperties = false;
  }

  if (schema.items || schema.type === 'array') {
    normalized.type = 'array';
    normalized.items = normalizeEyraSchema(schema.items || { type: 'string' }, depth + 1);
  }

  return normalized;
}
