// @ts-nocheck
import { resolveEyraAiProvider, requestEyraAiProvider } from '../eyra-ai-provider.mjs';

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
  if (provider.provider === 'none') {
    throw new ResearchAiError('EYRA_AI_PROVIDER is not configured. Choose an explicit provider before adding credentials.', 503);
  }
  if (provider.provider === 'ollama' && !provider.configured) throw new ResearchAiError('Local Ollama is unavailable.', 503);
  if (provider.publicOrMetered && !provider.apiKey) {
    throw new ResearchAiError(
      provider.provider === 'gateway' ? 'AI Gateway credentials are not configured.' : 'OPENAI_API_KEY is not configured.',
      503,
    );
  }
  const requestBody = {
      model: provider.model,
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
  };
  const response = await requestEyraAiProvider({
    fetcher, requestBody, requestHeaders,
    providerRequest: {
      method: 'POST',
      headers: { ...(provider.apiKey ? { authorization: 'Bearer ' + provider.apiKey } : {}), 'content-type': 'application/json' },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(30_000),
    },
  });
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    throw new ResearchAiError('Structured research response failed.', response.status);
  }
  const body = await response.json().catch(() => ({}));
  const text = extractOutputText(body);
  try { return JSON.parse(text); }
  catch { throw new ResearchAiError('The provider returned invalid structured JSON.', 502); }
}
