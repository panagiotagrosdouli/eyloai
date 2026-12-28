// @ts-nocheck
import { structuredResponse } from './openai.mjs';

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      minItems: 1,
      maxItems: 20,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['index', 'kept', 'tier', 'scores', 'reason'],
        properties: {
          index: { type: 'integer', minimum: 0, maximum: 19 },
          kept: { type: 'boolean' },
          tier: { type: 'string', enum: ['foundational', 'frontier', 'supporting'] },
          scores: {
            type: 'object',
            additionalProperties: false,
            required: ['scientific_relevance', 'technology_match', 'application_match', 'research_impact', 'overall'],
            properties: {
              scientific_relevance: { type: 'integer', minimum: 0, maximum: 100 },
              technology_match: { type: 'integer', minimum: 0, maximum: 100 },
              application_match: { type: 'integer', minimum: 0, maximum: 100 },
              research_impact: { type: 'integer', minimum: 0, maximum: 100 },
              overall: { type: 'integer', minimum: 0, maximum: 100 },
            },
          },
          reason: { type: 'string' },
        },
      },
    },
  },
};

function tokens(value) {
  return new Set(String(value || '').toLowerCase().split(/[^a-z0-9]+/).filter(item => item.length > 2));
}

function deterministic(candidate, understanding) {
  const wanted = tokens([understanding?.domain, understanding?.technology, understanding?.application_area, ...(understanding?.key_terms || [])].join(' '));
  const haystack = tokens([candidate.title, candidate.abstract, ...(candidate.authors || [])].join(' '));
  const overlap = [...wanted].filter(token => haystack.has(token)).length;
  const relevance = Math.min(100, 25 + overlap * 9);
  const impact = Math.min(100, 20 + Math.round(Number(candidate.citationCount || 0) > 0 ? Math.log10(Number(candidate.citationCount) + 1) * 22 : 0));
  const overall = Math.round(relevance * 0.45 + impact * 0.25 + 45 * 0.3);
  return {
    kept: overall >= 35,
    tier: overall >= 70 ? 'frontier' : (overall >= 50 ? 'foundational' : 'supporting'),
    scores: { scientific_relevance: relevance, technology_match: relevance, application_match: relevance, research_impact: impact, overall },
    reason: 'Deterministic fallback based on query-term overlap and citation metadata; human review is required.',
  };
}

function normaliseItem(item, index, fallback) {
  const scores = item?.scores || fallback.scores;
  return {
    index,
    kept: item?.kept === true,
    tier: ['foundational', 'frontier', 'supporting'].includes(item?.tier) ? item.tier : fallback.tier,
    scores: {
      scientific_relevance: Math.max(0, Math.min(100, Number(scores.scientific_relevance ?? fallback.scores.scientific_relevance))),
      technology_match: Math.max(0, Math.min(100, Number(scores.technology_match ?? fallback.scores.technology_match))),
      application_match: Math.max(0, Math.min(100, Number(scores.application_match ?? fallback.scores.application_match))),
      research_impact: Math.max(0, Math.min(100, Number(scores.research_impact ?? fallback.scores.research_impact))),
      overall: Math.max(0, Math.min(100, Number(scores.overall ?? fallback.scores.overall))),
    },
    reason: String(item?.reason || fallback.reason).slice(0, 500),
  };
}

export async function scoreResearchCandidates(candidates, understanding, options = {}) {
  const top = candidates.slice(0, 20);
  if (!top.length) return { scored: [], warnings: [] };
  const fallback = top.map(candidate => deterministic(candidate, understanding));
  try {
    const payload = await structuredResponse({
      name: 'research_candidate_scoring',
      schema,
      instructions: 'Score only the supplied papers. Reject papers that merely mention the topic or do not make the technology/application a meaningful component. Never infer facts not present in the supplied title/abstract/metadata.',
      input: JSON.stringify(top.map((candidate, index) => ({
        index,
        title: candidate.title,
        abstract: String(candidate.abstract || '').slice(0, 1800),
        year: candidate.year,
        citations: candidate.citationCount,
        source: candidate.source,
      }))),
      fetcher: options.fetcher,
      requestHeaders: options.requestHeaders,
      maxOutputTokens: 3500,
    });
    const byIndex = new Map((payload?.items || []).map(item => [Number(item.index), item]));
    const scored = top.map((candidate, index) => ({ ...candidate, ...normaliseItem(byIndex.get(index), index, fallback[index]) }));
    return { scored: keepAtLeastThree(scored), warnings: [] };
  } catch (error) {
    return {
      scored: keepAtLeastThree(top.map((candidate, index) => ({ ...candidate, ...normaliseItem(null, index, fallback[index]) }))),
      warnings: [{ provider: 'openai', code: 'AI_UNAVAILABLE', message: error?.message || 'Candidate scoring used deterministic fallback.' }],
    };
  }
}

export function keepAtLeastThree(scored) {
  const ordered = [...scored].sort((a, b) => b.scores.overall - a.scores.overall);
  const kept = ordered.filter(item => item.kept);
  if (kept.length >= 3 || ordered.length <= 3) return ordered;
  const keepIds = new Set(kept.map(item => item.index));
  for (const item of ordered) {
    if (keepIds.size >= 3) break;
    keepIds.add(item.index);
    item.kept = true;
    item.belowThreshold = true;
  }
  return ordered;
}
