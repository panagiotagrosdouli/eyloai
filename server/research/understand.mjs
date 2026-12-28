// @ts-nocheck
import { structuredResponse } from './openai.mjs';

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['domain', 'subdomain', 'research_objective', 'methodology', 'technology', 'application_area', 'desired_outcome', 'key_terms', 'interpretations'],
  properties: {
    domain: { type: 'string' },
    subdomain: { type: 'string' },
    research_objective: { type: 'string' },
    methodology: { type: 'string' },
    technology: { type: 'string' },
    application_area: { type: 'string' },
    desired_outcome: { type: 'string' },
    key_terms: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 12 },
    interpretations: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 5 },
  },
};

function fallback(query) {
  const terms = String(query || '').trim().split(/\s+/).filter(Boolean).slice(0, 12);
  return {
    domain: '',
    subdomain: '',
    research_objective: query,
    methodology: '',
    technology: '',
    application_area: '',
    desired_outcome: '',
    key_terms: terms.length ? terms : [query],
    interpretations: [query],
  };
}

function clean(result, query) {
  const base = fallback(query);
  const keyTerms = Array.isArray(result?.key_terms) ? result.key_terms.map(String).map(item => item.trim()).filter(Boolean).slice(0, 12) : base.key_terms;
  const interpretations = Array.isArray(result?.interpretations)
    ? result.interpretations.map(String).map(item => item.trim()).filter(Boolean).slice(0, 5)
    : [];
  return {
    ...base,
    ...Object.fromEntries(['domain', 'subdomain', 'research_objective', 'methodology', 'technology', 'application_area', 'desired_outcome'].map(key => [key, String(result?.[key] || base[key]).trim()])),
    key_terms: keyTerms.length ? keyTerms : base.key_terms,
    interpretations: interpretations.length ? interpretations : [query],
  };
}

export async function understandResearchQuestion(query, options = {}) {
  try {
    const result = await structuredResponse({
      name: 'research_question_understanding',
      schema,
      instructions: 'Decompose the research question for scholarly retrieval. Interpretations must be short keyword phrases, never full sentences. Do not invent facts or sources.',
      input: String(query).trim(),
      fetcher: options.fetcher,
      requestHeaders: options.requestHeaders,
      maxOutputTokens: 1400,
    });
    return { understanding: clean(result, query), warnings: [] };
  } catch (error) {
    return {
      understanding: fallback(query),
      warnings: [{ provider: 'openai', code: 'AI_UNAVAILABLE', message: error?.message || 'Question understanding was unavailable; the raw query was used.' }],
    };
  }
}
