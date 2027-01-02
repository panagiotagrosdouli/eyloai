// @ts-nocheck
import { searchAllPapersWithStatus, searchOpenAlexAuthors } from '@/lib/eyra-api';

// The repository's discovery engine is provider-backed rather than a single
// exported function. This adapter gives universal search one stable entry
// point without duplicating retrieval, ranking, or provider logic.
export async function runResearchDiscovery(query, { signal, onStage } = {}) {
  const stage = value => onStage?.(value);
  stage('understanding');
  const term = String(query || '').trim();
  if (!term) throw new Error('A research query is required.');
  stage('retrieving');
  const [papersResult, researchersResult] = await Promise.all([
    searchAllPapersWithStatus(term, { limit: 12, signal }),
    searchOpenAlexAuthors(term, 8, { throwOnError: true, signal, publicationFallback: false }),
  ]);
  stage('scoring');
  const researchers = Array.isArray(researchersResult) ? researchersResult : (researchersResult?.researchers || []);
  stage('synthesizing');
  return {
    query: term,
    papers: papersResult?.papers || [],
    researchers,
    source_status: papersResult?.source_status || [],
    summary: `Found ${papersResult?.papers?.length || 0} papers and ${researchers.length} researchers across connected scholarly sources.`,
  };
}

