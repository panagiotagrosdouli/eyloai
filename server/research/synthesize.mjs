// @ts-nocheck
import { structuredResponse } from './openai.mjs';

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['research_directions', 'pathway', 'goal_analysis', 'data_summary', 'key_findings', 'research_gaps', 'trends', 'funding_opportunities', 'suggested_roles', 'roadmap', 'keywords', 'confidence_overall'],
  properties: {
    research_directions: { type: 'array', maxItems: 3, items: { type: 'object', additionalProperties: false, required: ['title', 'description', 'key_researcher_names', 'evidence'], properties: { title: { type: 'string' }, description: { type: 'string' }, key_researcher_names: { type: 'array', items: { type: 'string' } }, evidence: { type: 'array', items: { type: 'integer' } } } } },
    pathway: { type: 'object', additionalProperties: false, required: ['start_here', 'current_frontier'], properties: { start_here: { type: 'array', maxItems: 5, items: { type: 'object', additionalProperties: false, required: ['paper_index', 'reason'], properties: { paper_index: { type: 'integer' }, reason: { type: 'string' } } } }, current_frontier: { type: 'array', maxItems: 5, items: { type: 'object', additionalProperties: false, required: ['paper_index', 'reason'], properties: { paper_index: { type: 'integer' }, reason: { type: 'string' } } } } } },
    goal_analysis: { type: 'string' },
    data_summary: { type: 'object', additionalProperties: false, required: ['total_papers', 'total_researchers', 'date_range', 'top_researcher'], properties: { total_papers: { type: 'integer' }, total_researchers: { type: 'integer' }, date_range: { type: 'string' }, top_researcher: { type: 'string' } } },
    key_findings: { type: 'array', maxItems: 4, items: { type: 'object', additionalProperties: false, required: ['finding', 'evidence', 'confidence'], properties: { finding: { type: 'string' }, evidence: { type: 'array', items: { type: 'integer' } }, confidence: { type: 'string', enum: ['HIGH', 'MEDIUM', 'LOW'] } } } },
    research_gaps: { type: 'array', maxItems: 3, items: { type: 'string' } },
    trends: { type: 'array', maxItems: 4, items: { type: 'object', additionalProperties: false, required: ['title', 'description', 'evidence', 'year_range'], properties: { title: { type: 'string' }, description: { type: 'string' }, evidence: { type: 'array', items: { type: 'integer' } }, year_range: { type: 'string' } } } },
    funding_opportunities: { type: 'array', maxItems: 5, items: { type: 'object', additionalProperties: false, required: ['title', 'type', 'description', 'match_reason', 'source', 'url'], properties: { title: { type: 'string' }, type: { type: 'string' }, description: { type: 'string' }, match_reason: { type: 'string' }, source: { type: 'string' }, url: { type: 'string' } } } },
    suggested_roles: { type: 'array', maxItems: 4, items: { type: 'object', additionalProperties: false, required: ['role', 'expertise', 'why_needed', 'evidence'], properties: { role: { type: 'string' }, expertise: { type: 'string' }, why_needed: { type: 'string' }, evidence: { type: 'array', items: { type: 'integer' } } } } },
    roadmap: { type: 'array', maxItems: 5, items: { type: 'object', additionalProperties: false, required: ['timeframe', 'title', 'tasks'], properties: { timeframe: { type: 'string' }, title: { type: 'string' }, tasks: { type: 'array', maxItems: 3, items: { type: 'string' } } } } },
    keywords: { type: 'array', maxItems: 8, items: { type: 'string' } },
    confidence_overall: { type: 'string', enum: ['HIGH', 'MEDIUM', 'LOW'] },
  },
};

function confidence(count) {
  return count >= 8 ? 'HIGH' : (count >= 3 ? 'MEDIUM' : 'LOW');
}

function fallback({ query, scored, researchers, institutions }) {
  const kept = scored.filter(item => item.kept).slice(0, 5);
  const directions = kept.slice(0, 3).map(item => ({
    title: item.title,
    description: String(item.abstract || 'Review the supplied paper and verify its original methods and results.').slice(0, 300),
    key_researcher_names: [],
    evidence: [item.index],
  }));
  return {
    research_directions: directions,
    pathway: {
      start_here: kept.slice(0, 3).map(item => ({ paper_index: item.index, reason: 'High-ranked starting point in the retrieved evidence set.' })),
      current_frontier: kept.slice(-3).map(item => ({ paper_index: item.index, reason: 'Recent or high-impact item in the retrieved evidence set.' })),
    },
    goal_analysis: 'Research question: ' + query + '. The pathway is grounded in retrieved records; inspect the original sources before drawing conclusions.',
    data_summary: {
      total_papers: scored.length,
      total_researchers: researchers.length,
      date_range: dateRange(scored),
      top_researcher: researchers[0]?.name || '',
    },
    key_findings: kept.slice(0, 4).map(item => ({ finding: item.title, evidence: [item.index], confidence: 'LOW' })),
    research_gaps: [],
    trends: [],
    funding_opportunities: [],
    suggested_roles: [],
    roadmap: [
      { timeframe: 'Now', title: 'Verify the starting papers', tasks: ['Open the original records', 'Check methods and limitations', 'Record inclusion decisions'] },
      { timeframe: 'Next', title: 'Compare the evidence', tasks: ['Group papers by method', 'Compare outcomes', 'Document disagreements'] },
    ],
    keywords: [],
    confidence_overall: confidence(kept.length),
  };
}

function dateRange(records) {
  const years = records.map(item => Number(item.year)).filter(Number.isInteger).sort((a, b) => a - b);
  return years.length ? years[0] + '-' + years.at(-1) : 'Unavailable';
}

function validIndex(index, max) {
  return Number.isInteger(Number(index)) && Number(index) >= 0 && Number(index) < max;
}

function clean(result, fallbackValue, scored, researcherNames) {
  const known = new Set(researcherNames);
  const cleanDirection = direction => ({
    title: String(direction?.title || '').slice(0, 240),
    description: String(direction?.description || '').slice(0, 700),
    key_researcher_names: Array.isArray(direction?.key_researcher_names) ? direction.key_researcher_names.map(String).filter(name => known.has(name)) : [],
    evidence: Array.isArray(direction?.evidence) ? direction.evidence.map(Number).filter(index => validIndex(index, scored.length)).slice(0, 6) : [],
  });
  const cleanPath = item => ({ paper_index: Number(item?.paper_index), reason: String(item?.reason || '').slice(0, 500) });
  return {
    ...fallbackValue,
    ...result,
    research_directions: Array.isArray(result?.research_directions) ? result.research_directions.map(cleanDirection).filter(item => item.title) : fallbackValue.research_directions,
    pathway: {
      start_here: Array.isArray(result?.pathway?.start_here) ? result.pathway.start_here.map(cleanPath).filter(item => validIndex(item.paper_index, scored.length)).slice(0, 5) : fallbackValue.pathway.start_here,
      current_frontier: Array.isArray(result?.pathway?.current_frontier) ? result.pathway.current_frontier.map(cleanPath).filter(item => validIndex(item.paper_index, scored.length)).slice(0, 5) : fallbackValue.pathway.current_frontier,
    },
    key_findings: Array.isArray(result?.key_findings) ? result.key_findings.slice(0, 4).map(item => ({ finding: String(item.finding || '').slice(0, 600), evidence: (item.evidence || []).map(Number).filter(index => validIndex(index, scored.length)), confidence: ['HIGH', 'MEDIUM', 'LOW'].includes(item.confidence) ? item.confidence : 'LOW' })) : fallbackValue.key_findings,
    funding_opportunities: [],
    confidence_overall: ['HIGH', 'MEDIUM', 'LOW'].includes(result?.confidence_overall) ? result.confidence_overall : fallbackValue.confidence_overall,
  };
}

export async function synthesizeResearch(input, options = {}) {
  const fallbackValue = fallback(input);
  const names = input.researchers.map(item => item.name).filter(Boolean);
  try {
    const result = await structuredResponse({
      name: 'research_pathway_synthesis',
      schema,
      instructions: 'Synthesize only from the supplied records. Evidence fields must contain supplied paper indices. Researcher names must be copied exactly from the supplied researcher list. Do not invent funding programmes. If funding is not verified by a provider, return an empty list.',
      input: JSON.stringify({
        query: input.query,
        understanding: input.understanding,
        papers: input.scored.map(item => ({ index: item.index, title: item.title, abstract: String(item.abstract || '').slice(0, 1200), year: item.year, source: item.source, kept: item.kept, tier: item.tier })),
        researchers: input.researchers.slice(0, 20).map(item => ({ name: item.name, institution: item.institution, worksCount: item.worksCount, citationCount: item.citationCount })),
        institutions: input.institutions.slice(0, 20).map(item => ({ name: item.name, country: item.country })),
      }),
      fetcher: options.fetcher,
      requestHeaders: options.requestHeaders,
      maxOutputTokens: 4500,
    });
    return {
      synthesis: clean(result, fallbackValue, input.scored, names),
      warnings: [{ provider: 'funding', code: 'UNVERIFIED', message: 'Funding opportunities were withheld because no verified funding provider was configured.' }],
    };
  } catch (error) {
    return {
      synthesis: fallbackValue,
      warnings: [{ provider: 'openai', code: 'AI_UNAVAILABLE', message: error?.message || 'Synthesis used a grounded fallback.' }, { provider: 'funding', code: 'UNVERIFIED', message: 'Funding opportunities were withheld because no verified funding provider was configured.' }],
    };
  }
}
