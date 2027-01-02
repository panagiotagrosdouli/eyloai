import { readBoundedScholarlyResponse } from '../src/lib/discovery-response-limit.mjs';

const HTTPS_LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function headerValue(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') return String(headers.get(name) || '').trim();
  const value = headers[name] ?? headers[name.toLowerCase()] ?? headers[name.toUpperCase()];
  return Array.isArray(value) ? String(value[0] || '').trim() : String(value || '').trim();
}

const VERCEL_GATEWAY_URL = 'https://ai-gateway.vercel.sh/v1';
const GROQ_URL = 'https://api.groq.com/openai/v1';
const GROQ_MODEL = 'openai/gpt-oss-120b';
const GROQ_MAX_OUTPUT_TOKENS = 3000;
const OVH_HOST = 'oai.endpoints.kepler.ai.cloud.ovh.net';
// Marks OVHcloud's documented keyless tier (2 requests/minute per IP and model).
// It is never sent: gatewayHeaders() removes the Authorization header instead.
const ANONYMOUS_CREDENTIAL = 'anonymous';

function gatewayBaseUrl(env) {
  const configured = typeof env.AI_GATEWAY_BASE_URL === 'string' ? env.AI_GATEWAY_BASE_URL.trim() : '';
  return (configured || VERCEL_GATEWAY_URL).replace(/\/+$/, '');
}

function gatewayHost(baseUrl) {
  try {
    const url = new URL(baseUrl);
    return url.protocol === 'https:' && !url.username && !url.password ? url.hostname : '';
  } catch { return ''; }
}

/** OVHcloud expects chat-style tool history inside the Responses input list. */
function ovhInput(input) {
  if (!Array.isArray(input)) return input;
  const names = new Map();
  const items = [];
  for (const item of input) {
    if (item?.type === 'reasoning') continue;
    if (item?.type === 'function_call') {
      names.set(item.call_id, item.name);
      const call = { id: item.call_id, type: 'function', function: { name: item.name, arguments: item.arguments } };
      const previous = items.at(-1);
      if (previous?.tool_calls) previous.tool_calls.push(call);
      else items.push({ type: 'message', role: 'assistant', tool_calls: [call] });
    } else if (item?.type === 'function_call_output') {
      items.push({ type: 'message', role: 'tool', tool_call_id: item.call_id, name: names.get(item.call_id), content: item.output });
    } else {
      items.push(item?.type ? item : { type: 'message', ...item });
    }
  }
  return items;
}

/**
 * OVHcloud documents a per-minute request limit and no usage quota, so its 429
 * always means "wait". Its error body lacks the OpenAI codes that say so.
 * @param {any} provider
 */
export function providerLimitsAreRateOnly(provider) {
  return provider?.provider === 'gateway' && gatewayHost(provider.baseUrl) === OVH_HOST;
}

/** @param {any} provider @param {Record<string, string>} headers */
export function gatewayHeaders(provider, headers) {
  if (provider.apiKey !== ANONYMOUS_CREDENTIAL || gatewayHost(provider.baseUrl) !== OVH_HOST) return headers;
  return Object.fromEntries(Object.entries(headers).filter(([name]) => name.toLowerCase() !== 'authorization'));
}

/**
 * Groq's Responses API rejects or ignores some OpenAI fields and its free plan
 * has a small per-minute token budget. Other gateways receive the body unchanged.
 */
export function gatewayRequestBody(baseUrl, body) {
  if (gatewayHost(baseUrl) === OVH_HOST) return { ...body, input: ovhInput(body.input) };
  if (gatewayHost(baseUrl) !== 'api.groq.com') return body;
  const { store: _store, ...rest } = body;
  return {
    ...rest,
    ...(Array.isArray(rest.input) ? { input: rest.input.filter(item => item?.type !== 'reasoning') } : {}),
    max_output_tokens: Math.min(GROQ_MAX_OUTPUT_TOKENS, Number(rest.max_output_tokens) || GROQ_MAX_OUTPUT_TOKENS),
    ...(String(rest.model || '').startsWith('openai/gpt-oss') ? { reasoning: { effort: 'low' } } : {}),
  };
}

function gatewayCredential(env, requestHeaders, host) {
  const apiKey = typeof env.AI_GATEWAY_API_KEY === 'string' ? env.AI_GATEWAY_API_KEY.trim() : '';
  if (apiKey) return apiKey;
  if (host === OVH_HOST) return ANONYMOUS_CREDENTIAL;
  // The deployment OIDC token is a Vercel credential. Never send it elsewhere.
  if (host !== 'ai-gateway.vercel.sh') return '';
  const localOidc = typeof env.VERCEL_OIDC_TOKEN === 'string' ? env.VERCEL_OIDC_TOKEN.trim() : '';
  if (localOidc) return localOidc;
  // Deployed Vercel Functions receive the short-lived OIDC token in a
  // request header instead of exposing it as a runtime environment variable.
  if (env.VERCEL === '1') return headerValue(requestHeaders, 'x-vercel-oidc-token');
  return '';
}

/** @param {NodeJS.ProcessEnv} env @param {{ requestHeaders?: any }} [options] */
export function resolveEyraAiProvider(env = process.env, options = {}) {
  const requestHeaders = options.requestHeaders;
  const provider = typeof env.EYRA_AI_PROVIDER === 'string'
    ? env.EYRA_AI_PROVIDER.trim().toLowerCase()
    : '';

  // Provider choice is an explicit operator decision. A key by itself must
  // never select a metered provider or make an incomplete deployment appear
  // ready. This is intentionally fail-closed for old environments too.
  if (!provider) return { provider: 'none' };
  if (provider === 'gateway' || provider === 'ai-gateway') {
    // A Groq key belongs to one host, so the key alone replaces whichever gateway
    // address and model are configured and is never sent anywhere else.
    const groqKey = typeof env.GROQ_API_KEY === 'string' ? env.GROQ_API_KEY.trim() : '';
    if (groqKey) {
      return { provider: 'gateway', apiKey: groqKey, configured: true, baseUrl: GROQ_URL, model: GROQ_MODEL, publicOrMetered: true };
    }
    const baseUrl = gatewayBaseUrl(env);
    const host = gatewayHost(baseUrl);
    const credential = host ? gatewayCredential(env, requestHeaders, host) : '';
    return credential ? {
        provider: 'gateway',
        apiKey: credential,
        configured: true,
        baseUrl,
        model: env.AI_GATEWAY_MODEL || 'vercel/auto',
        publicOrMetered: true,
      }
      : {
        provider: 'gateway',
        configured: false,
        publicOrMetered: true,
      };
  }
  if (provider === 'openai') {
    const apiKey = typeof env.OPENAI_API_KEY === 'string' ? env.OPENAI_API_KEY.trim() : '';
    return apiKey
      ? { provider: 'openai', apiKey, configured: true, model: env.OPENAI_MODEL || 'gpt-5.6', publicOrMetered: true }
      : { provider: 'openai', configured: false, publicOrMetered: true };
  }
  if (provider === 'ollama') {
    const baseUrl = (env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/+$/, '');
    try {
      const url = new URL(baseUrl);
      if (!['http:', 'https:'].includes(url.protocol) || !HTTPS_LOCAL_HOSTS.has(url.hostname)
        || url.username || url.password || url.search || url.hash || url.pathname !== '/'
        || ['production', 'preview'].includes(env.VERCEL_ENV)) throw new Error();
    } catch {
      return { provider: 'ollama', configured: false, publicOrMetered: false };
    }
    return {
      provider: 'ollama',
      configured: true,
      baseUrl,
      model: env.OLLAMA_MODEL || 'qwen2.5',
      publicOrMetered: false,
    };
  }
  return { provider: 'invalid' };
}

function ollamaMessages(body) {
  const messages = [];
  if (typeof body.instructions === 'string' && body.instructions) {
    messages.push({ role: 'system', content: body.instructions });
  }
  const input = body.input;
  if (typeof input === 'string') {
    messages.push({ role: 'user', content: input });
  } else if (Array.isArray(input)) {
    for (const item of input) {
      if (!item || typeof item !== 'object') continue;
      if (item.type === 'function_call') {
        messages.push({ role: 'assistant', tool_calls: [{
          id: item.call_id,
          type: 'function',
          function: { name: item.name, arguments: item.arguments || '{}' },
        }] });
      } else if (item.type === 'function_call_output') {
        messages.push({ role: 'tool', tool_call_id: item.call_id, content: item.output || '' });
      } else if (typeof item.role === 'string') {
        messages.push({ role: item.role, content: typeof item.content === 'string' ? item.content : JSON.stringify(item.content ?? '') });
      }
    }
  }
  return messages;
}

function ollamaTools(body) {
  if (!Array.isArray(body.tools)) return undefined;
  return body.tools.map(tool => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));
}

function ollamaOutput(messageInput) {
  const message = messageInput;
  const output = [];
  if (typeof message.content === 'string' && message.content) {
    output.push({ type: 'message', content: [{ type: 'output_text', text: message.content }] });
  }
  for (const [index, call] of (Array.isArray(message.tool_calls) ? message.tool_calls : []).entries()) {
    output.push({
      type: 'function_call',
      call_id: call.id || `ollama_${index}`,
      name: call.function?.name,
      arguments: typeof call.function?.arguments === 'string'
        ? call.function.arguments
        : JSON.stringify(call.function?.arguments || {}),
    });
  }
  return output;
}

function ollamaResponseStream(body) {
  if (!body?.getReader) throw new Error('OLLAMA_STREAM_UNAVAILABLE');
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';
  let outputText = '';
  const toolCalls = [];
  let bytes = 0;
  let completed = false;
  const event = value => encoder.encode(`data: ${JSON.stringify(value)}\n\n`);
  return new ReadableStream({
    async pull(controller) {
      try {
        while (!completed) {
          const next = await reader.read();
          if (completed) return;
          bytes += next.value?.byteLength || 0;
          if (bytes > 2 * 1024 * 1024) throw new Error('OLLAMA_STREAM_LIMIT');
          buffer += decoder.decode(next.value || new Uint8Array(), { stream: !next.done });
          if (next.done && buffer.trim()) buffer += '\n';
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            if (!line.trim()) continue;
            let item;
            try { item = JSON.parse(line); } catch { throw new Error('OLLAMA_STREAM_INVALID'); }
            if (Array.isArray(item?.message?.tool_calls)) {
              for (const call of item.message.tool_calls) {
                if (toolCalls.length >= 32) throw new Error('OLLAMA_STREAM_LIMIT');
                toolCalls.push(call);
              }
            }
            if (item.error) throw new Error('OLLAMA_STREAM_FAILED');
            const delta = typeof item.message?.content === 'string' ? item.message.content : '';
            if (delta) {
              outputText += delta;
              controller.enqueue(event({ type: 'response.output_text.delta', delta }));
            }
            if (item.done === true) {
              completed = true;
              controller.enqueue(event({
                type: 'response.completed',
                response: {
                  id: item.id || `ollama-${Date.now()}`,
                  status: 'completed',
                  model: item.model,
                  output: ollamaOutput({ content: outputText, tool_calls: toolCalls }),
                },
              }));
              controller.close();
              void reader.cancel().catch(() => {});
              return;
            }
          }
          if (controller.desiredSize <= 0) return;
          if (next.done) throw new Error('OLLAMA_STREAM_INCOMPLETE');
        }
      } catch (error) {
        if (completed) return;
        completed = true;
        void reader.cancel().catch(() => {});
        controller.error(error);
      }
    },
    cancel(reason) { completed = true; return reader.cancel(reason); },
  });
}

// The model wrote an unusable tool call or JSON answer. Nothing ran, so the
// same request can be sent once more.
const RETRYABLE_GENERATION = new Set(['tool_use_failed', 'json_validate_failed']);

async function providerErrorCode(response) {
  try {
    const data = JSON.parse((await response.clone().text()).slice(0, 20_000));
    const code = String(data?.error?.code || data?.error?.type || '');
    // Only a short identifier is kept: the message can repeat what was asked.
    return /^[a-z0-9_.-]{1,60}$/i.test(code) ? code : 'unreported';
  } catch { return 'unreported'; }
}

/** @param {{ providerRequest?: any, requestBody?: any, env?: NodeJS.ProcessEnv, requestHeaders?: any, fetcher?: typeof fetch }} options */
export async function requestEyraAiProvider({ providerRequest, requestBody, env = process.env, requestHeaders, fetcher = globalThis.fetch } = {}) {
  const provider = resolveEyraAiProvider(env, { requestHeaders });
  if (provider.provider === 'openai') {
    if (!provider.configured && !provider.apiKey) throw new Error('OPENAI_NOT_CONFIGURED');
    return fetcher('https://api.openai.com/v1/responses', providerRequest);
  }
  if (provider.provider === 'gateway') {
    if (!provider.configured && !provider.apiKey) throw new Error('AI_GATEWAY_NOT_CONFIGURED');
    const body = gatewayRequestBody(provider.baseUrl, requestBody);
    const send = () => fetcher(`${provider.baseUrl}/responses`,
      body === requestBody ? providerRequest : {
        ...providerRequest, headers: gatewayHeaders(provider, providerRequest.headers || {}), body: JSON.stringify(body),
      });
    const response = await send();
    if (response.status !== 400 && response.status !== 422) return response;
    const code = await providerErrorCode(response);
    const retried = RETRYABLE_GENERATION.has(code);
    console.warn('EYRA provider rejected a request', { status: response.status, code, retried });
    return retried ? send() : response;
  }
  if (provider.provider !== 'ollama') throw new Error(provider.provider === 'invalid' ? 'AI_PROVIDER_INVALID' : 'AI_PROVIDER_NOT_CONFIGURED');

  if (!provider.configured) throw new Error('OLLAMA_BASE_URL_INVALID');
  const payload = {
    model: provider.model,
    messages: ollamaMessages(requestBody),
    stream: requestBody.stream === true,
    options: { num_predict: Math.min(4096, Math.max(1, Math.trunc(Number(requestBody.max_output_tokens) || 4096))) },
  };
  const tools = ollamaTools(requestBody);
  if (tools) payload.tools = tools;
  if (requestBody.text?.format?.type === 'json_schema') payload.format = requestBody.text.format.schema;

  const upstream = await fetcher(`${provider.baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: providerRequest.signal,
    redirect: 'error',
  });
  if (!upstream.ok) {
    return {
      ok: false,
      status: upstream.status,
      headers: upstream.headers,
      body: upstream.body,
      json: async () => ({ error: { code: 'OLLAMA_UPSTREAM_ERROR' } }),
    };
  }
  if (requestBody.stream === true) {
    return {
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/event-stream' }),
      body: ollamaResponseStream(upstream.body),
      json: async () => { throw new Error('OLLAMA_STREAM_JSON_UNAVAILABLE'); },
    };
  }
  let data;
  try {
    const bytes = await readBoundedScholarlyResponse(upstream, 2 * 1024 * 1024, providerRequest.signal);
    data = JSON.parse(bytes.toString('utf8'));
  } catch {
    providerRequest.signal?.throwIfAborted();
    throw new Error('OLLAMA_INVALID_RESPONSE');
  }
  if (!data?.message || data.error || data.done === false) throw new Error('OLLAMA_INVALID_RESPONSE');
  const output = ollamaOutput(data?.message || {});
  const normalized = {
    id: data?.id || `ollama-${Date.now()}`,
    status: 'completed',
    model: data?.model || provider.model,
    output,
  };
  return {
    ok: true,
    status: 200,
    headers: upstream.headers,
    body: upstream.body,
    json: async () => normalized,
  };
}
