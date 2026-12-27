const HTTPS_LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function gatewayCredential(env) {
  const apiKey = typeof env.AI_GATEWAY_API_KEY === 'string' ? env.AI_GATEWAY_API_KEY.trim() : '';
  if (apiKey) return apiKey;
  return typeof env.VERCEL_OIDC_TOKEN === 'string' ? env.VERCEL_OIDC_TOKEN.trim() : '';
}

export function resolveEyraAiProvider(env = process.env) {
  const provider = typeof env.EYRA_AI_PROVIDER === 'string'
    ? env.EYRA_AI_PROVIDER.trim().toLowerCase()
    : '';

  // Preserve existing deployments that already configure OPENAI_API_KEY.
  // A configured key is explicit legacy opt-in; new deployments should set
  // EYRA_AI_PROVIDER explicitly. Never fall back from an explicit provider.
  if (!provider) {
    const credential = gatewayCredential(env);
    if (credential) {
      return {
        provider: 'gateway',
        apiKey: credential,
        baseUrl: (env.AI_GATEWAY_BASE_URL || 'https://ai-gateway.vercel.sh/v1').replace(/\/+$/, ''),
        model: env.AI_GATEWAY_MODEL || 'vercel/auto',
        publicOrMetered: true,
      };
    }
    return env.OPENAI_API_KEY
      ? { provider: 'openai', apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL || 'gpt-5.6', publicOrMetered: true }
      : { provider: 'none' };
  }
  if (provider === 'gateway' || provider === 'ai-gateway') {
    const credential = gatewayCredential(env);
    return credential ? {
        provider: 'gateway',
        apiKey: credential,
        baseUrl: (env.AI_GATEWAY_BASE_URL || 'https://ai-gateway.vercel.sh/v1').replace(/\/+$/, ''),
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
    return env.OPENAI_API_KEY
      ? { provider: 'openai', apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL || 'gpt-5.6', publicOrMetered: true }
      : { provider: 'openai', configured: false, publicOrMetered: true };
  }
  if (provider === 'ollama') {
    return {
      provider: 'ollama',
      baseUrl: (env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/+$/, ''),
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

export async function requestEyraAiProvider({ providerRequest, requestBody, env = process.env }) {
  const provider = resolveEyraAiProvider(env);
  if (provider.provider === 'openai') {
    if (!provider.configured && !provider.apiKey) throw new Error('OPENAI_NOT_CONFIGURED');
    return fetch('https://api.openai.com/v1/responses', providerRequest);
  }
  if (provider.provider === 'gateway') {
    if (!provider.configured && !provider.apiKey) throw new Error('AI_GATEWAY_NOT_CONFIGURED');
    return fetch(`${provider.baseUrl}/responses`, providerRequest);
  }
  if (provider.provider !== 'ollama') throw new Error(provider.provider === 'invalid' ? 'AI_PROVIDER_INVALID' : 'AI_PROVIDER_NOT_CONFIGURED');

  let origin;
  try { origin = new URL(provider.baseUrl); } catch { throw new Error('OLLAMA_BASE_URL_INVALID'); }
  if (origin.protocol !== 'http:' && origin.protocol !== 'https:') throw new Error('OLLAMA_BASE_URL_INVALID');
  if (origin.protocol === 'http:' && !HTTPS_LOCAL_HOSTS.has(origin.hostname)) throw new Error('OLLAMA_REMOTE_HTTP_NOT_ALLOWED');

  const payload = {
    model: provider.model,
    messages: ollamaMessages(requestBody),
    stream: false,
  };
  const tools = ollamaTools(requestBody);
  if (tools) payload.tools = tools;
  if (requestBody.text?.format?.type === 'json_schema') payload.format = requestBody.text.format.schema;

  const upstream = await fetch(`${provider.baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: providerRequest.signal,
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
  const data = await upstream.json();
  const message = data?.message || {};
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
