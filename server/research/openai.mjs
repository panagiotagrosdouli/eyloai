// @ts-nocheck
import { resolveEyraAiProvider } from '../eyra-ai-provider.mjs';

export class ResearchAiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ResearchAiError';
    this.status = status;
  }
}

function extractOutputText(payload) {
  if (typeof payload?.output_text === 'string') return payload.output_text;
  return (payload?.output || [])
    .flatMap(item => item?.content || [])
    .map(item => item?.text || item?.value || '')
    .filter(Boolean)
    .join('');
}

export async function structuredResponse({ name, schema, instructions, input, maxOutputTokens = 3000, fetcher = globalThis.fetch, requestHeaders } = {}) {
  const provider = resolveEyraAiProvider(process.env, { requestHeaders });
  if (provider.provider === 'invalid') throw new ResearchAiError('EYRA AI provider configuration is invalid.', 503);
  if (provider.provider !== 'openai' && provider.provider !== 'gateway') {
    throw new ResearchAiError(
      provider.provider === 'none'
        ? 'EYRA_AI_PROVIDER is not configured; choose an explicit provider before adding credentials.'
        : 'The configured EYRA provider does not support structured research responses.',
      503,
    );
  }
  if (!provider.apiKey) {
    throw new ResearchAiError(
      provider.provider === 'gateway' ? 'AI Gateway credentials are not configured.' : 'OPENAI_API_KEY is not configured.',
      503,
    );
  }
  const endpoint = provider.provider === 'gateway'
    ? `${provider.baseUrl}/responses`
    : 'https://api.openai.com/v1/responses';
  const response = await fetcher(endpoint, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + provider.apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: provider.model || process.env.OPENAI_MODEL || 'gpt-5.6',
      instructions,
      input,
      max_output_tokens: maxOutputTokens,
      text: {
        format: {
          type: 'json_schema',
          name,
          strict: true,
          schema,
        },
      },
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ResearchAiError(body?.error?.message || 'OpenAI structured response failed.', response.status);
  const text = extractOutputText(body);
  try { return JSON.parse(text); }
  catch { throw new ResearchAiError('OpenAI returned invalid structured JSON.', 502); }
}
