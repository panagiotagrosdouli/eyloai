// @ts-nocheck
import { authenticateBearer, readCachedRun, writeRun } from './cache.mjs';
import { retrieveResearch } from './providers.mjs';
import { understandResearchQuestion } from './understand.mjs';
import { scoreResearchCandidates } from './score.mjs';
import { synthesizeResearch } from './synthesize.mjs';
import { reserveResearchAction } from './quota.mjs';

function uniqueWarnings(items) {
  const seen = new Set();
  return items.filter(item => {
    const key = [item?.provider, item?.code, item?.message].join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return item;
  });
}

function cleanQuery(value) {
  const query = String(value || '').trim().replace(/\s+/g, ' ');
  if (!query || query.length > 500) throw Object.assign(new Error('A research question of 1-500 characters is required.'), { code: 'INVALID_QUERY', status: 400 });
  return query;
}

export async function runResearchPipeline({ query: rawQuery, authorization, fetcher = globalThis.fetch, requestHeaders, reserveAction = reserveResearchAction } = {}) {
  const query = cleanQuery(rawQuery);
  const token = String(authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) throw Object.assign(new Error('Authentication required.'), { code: 'AUTH_REQUIRED', status: 401 });
  const user = await authenticateBearer(token, { fetcher });
  const cached = await readCachedRun(query, token, { fetcher });
  if (cached.value) return { ...cached.value, meta: { ...(cached.value.meta || {}), cache: 'HIT' } };

  // Reserve before any metered call; cached results stay free.
  const refund = await reserveAction(authorization, { requestHeaders });
  try {
    return await buildPathway({ query, token, user, cached, fetcher, requestHeaders });
  } catch (error) {
    await refund();
    throw error;
  }
}

async function buildPathway({ query, token, user, cached, fetcher, requestHeaders }) {
  const understanding = await understandResearchQuestion(query, { fetcher, requestHeaders });
  const retrieval = await retrieveResearch({
    query,
    interpretations: understanding.understanding.interpretations,
    keyTerms: understanding.understanding.key_terms,
    fetcher,
  });
  const scored = await scoreResearchCandidates(retrieval.records, understanding.understanding, { fetcher, requestHeaders });
  const synthesis = await synthesizeResearch({
    query,
    understanding: understanding.understanding,
    scored: scored.scored,
    researchers: retrieval.researchers,
    institutions: retrieval.institutions,
  }, { fetcher, requestHeaders });

  const warnings = uniqueWarnings([
    ...(cached.warning ? [cached.warning] : []),
    ...understanding.warnings,
    ...retrieval.warnings,
    ...scored.warnings,
    ...synthesis.warnings,
  ]);
  const result = {
    query,
    understanding: understanding.understanding,
    papers: scored.scored.map(({ abstract, ...paper }) => ({ ...paper, abstract: String(abstract || '').slice(0, 12000) })),
    researchers: retrieval.researchers,
    institutions: retrieval.institutions,
    pathway: synthesis.synthesis,
    warnings,
    meta: {
      cache: 'MISS',
      queries_used: retrieval.queriesUsed,
      generated_at: new Date().toISOString(),
      evidence_only: true,
    },
  };
  const saved = await writeRun(query, user.id, result, token, { fetcher });
  if (saved.warning) result.warnings = uniqueWarnings([...result.warnings, saved.warning]);
  return result;
}
