// @ts-nocheck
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

export async function structuredResponse({ name, schema, instructions, input, maxOutputTokens = 3000, fetcher = globalThis.fetch } = {}) {
  const apiKey = String(process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) throw new ResearchAiError('OPENAI_API_KEY is not configured.', 503);
  const response = await fetcher('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.RESEARCH_PIPELINE_MODEL || process.env.OPENAI_MODEL || 'gpt-5.6',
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
