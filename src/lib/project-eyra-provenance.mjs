import { checkReportCitationIds } from './eyra-citation-ids.mjs';
import { safeResearchSourceUrl } from './research-source-url.mjs';

// Positional IDs are bound to the exact prompt order. Do not silently drop
// malformed entries and renumber subsequent records.
function projectSourceRows(records, prefix, limit, labelField, urlField) {
  if (!Array.isArray(records)) throw new Error('Invalid retrieved source records; regenerate before saving.');
  return Array.from(records.slice(0, limit), (record, index) => {
    if (!record || typeof record !== 'object' || Array.isArray(record)
      || !Object.hasOwn(record, labelField) || typeof record[labelField] !== 'string'
      || !record[labelField].trim()) {
      throw new Error('Invalid retrieved source records; regenerate before saving.');
    }
    return { id: prefix + (index + 1), label: record[labelField],
      source: prefix === 'P' ? record : { url: record[urlField] } };
  });
}

function projectSourceRegister({ papers = [], researchers = [], opportunities = [] }) {
  return [
    ...projectSourceRows(papers, 'P', 10, 'title', 'url'),
    ...projectSourceRows(researchers, 'R', 8, 'name', 'profile_url'),
    ...projectSourceRows(opportunities, 'F', 8, 'title', 'source_url'),
  ];
}

/**
 * Validate citations against records retrieved for one actual project analysis
 * request. This checks ID provenance, NOT whether an abstract supports a claim.
 */
export function validateProjectEyraReport(result, { papers = [], researchers = [], opportunities = [], hasLiveEvidence = false } = {}) {
  if (typeof result !== 'string' || !result.trim() || result.length > 24000) {
    throw new Error('EYRA did not return a valid evidence report; no analysis was saved.');
  }
  const sources = projectSourceRegister({ papers, researchers, opportunities });
  const check = checkReportCitationIds(result, sources);
  if (!check.valid) {
    throw new Error('EYRA cited an unverified source ID. No analysis was saved; regenerate before relying on the report.');
  }
  if ((hasLiveEvidence || sources.length > 0) && !check.citedIds.length) {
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
  const sources = projectSourceRegister({ papers, researchers, opportunities })
    .map(row => ({ id: row.id, label: row.label, url: safeResearchSourceUrl(row.source) }));
  const clean = value => String(value || 'Record title unavailable').replace(/[\u0000-\u001f\u007f]+/g,' ').slice(0,500).replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/([\\`*_{}\[\]()#+.!|~])/g,'\\$1');
  return report + '\n\n## Retrieved source register (EYLO)\n\n' + (sources.length ? sources.map(row=>'- ['+row.id+'] '+clean(row.label)+(row.url?' — '+row.url:' — no validated source link')).join('\n') : 'No live records were retrieved. Saved workspace material was not independently verified.') + '\n\nIdentifier matching does not verify scientific claims or funding eligibility.';
}
