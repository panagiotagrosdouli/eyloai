import { checkReportCitationIds } from './eyra-citation-ids.mjs';
import { safeResearchSourceUrl } from './research-source-url.mjs';

/**
 * Validate citations against records retrieved for one actual project analysis
 * request. This checks ID provenance, NOT whether an abstract supports a claim.
 */
export function validateProjectEyraReport(result, { papers = [], researchers = [], opportunities = [], hasLiveEvidence = false } = {}) {
  if (typeof result !== 'string' || !result.trim() || result.length > 24000) {
    throw new Error('EYRA did not return a valid evidence report; no analysis was saved.');
  }
  const sources = [
    ...papers.slice(0, 10).map((_, index) => ({ id: `P${index + 1}` })),
    ...researchers.slice(0, 8).map((_, index) => ({ id: `R${index + 1}` })),
    ...opportunities.slice(0, 8).map((_, index) => ({ id: `F${index + 1}` })),
  ];
  const check = checkReportCitationIds(result, sources);
  if (!check.valid) {
    throw new Error('EYRA cited an unverified source ID. No analysis was saved; regenerate before relying on the report.');
  }
  if (hasLiveEvidence && !check.citedIds.length) {
    throw new Error('EYRA omitted source IDs from a report with retrieved evidence. No sourced analysis was saved.');
  }
  return result;
}

export function normalizeProjectPublicQuery(value) {
  if (typeof value !== 'string' || value.length > 200) throw new Error('Public search query must be at most 200 characters.');
  return value.trim();
}

/** Build the source appendix from exact retrieval records, never model text. */
export function appendProjectEyraSources(report, { papers = [], researchers = [], opportunities = [] } = {}) {
  const sources = [
    ...papers.slice(0,10).map((paper,i)=>({id:'P'+(i+1),label:paper.title,url:safeResearchSourceUrl(paper)})),
    ...researchers.slice(0,8).map((person,i)=>({id:'R'+(i+1),label:person.name,url:safeResearchSourceUrl({url:person.profile_url})})),
    ...opportunities.slice(0,8).map((item,i)=>({id:'F'+(i+1),label:item.title,url:safeResearchSourceUrl({url:item.source_url})})),
  ];
  const clean = value => String(value || 'Record title unavailable').replace(/[\u0000-\u001f\u007f]+/g,' ').slice(0,500).replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/([\\`*_{}\[\]()#+.!|~])/g,'\\$1');
  return report + '\n\n## Retrieved source register (EYLO)\n\n' + (sources.length ? sources.map(row=>'- ['+row.id+'] '+clean(row.label)+(row.url?' — '+row.url:' — no validated source link')).join('\n') : 'No live records were retrieved. Saved workspace material was not independently verified.') + '\n\nIdentifier matching does not verify scientific claims or funding eligibility.';
}
