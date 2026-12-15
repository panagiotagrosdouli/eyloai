import { REVIEW_SCREENING_LIMIT } from './literature-review-protocol.mjs';

/**
 * A documentation inventory, not a quality score, reporting guideline
 * certification or a claim that a review is exhaustive.
 * @param {{libraryRowsShown?: number, listLimit?: number, hasMoreLibraryPapers?: boolean}} options
 */
export function auditReviewMethods(protocol = {}, options = {}) {
  const { libraryRowsShown = 0, listLimit = 100, hasMoreLibraryPapers } = options;
  const has = key => typeof protocol?.[key] === 'string' && protocol[key].trim().length > 0;
  const searchDate = typeof protocol?.search_date === 'string' ? protocol.search_date.trim() : '';
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(searchDate) ? new Date(searchDate + 'T00:00:00Z') : null;
  const validDate = Boolean(parsedDate && Number.isFinite(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === searchDate);
  const entries = [
    { id: 'question', label: 'Research question recorded', recorded: has('question') },
    { id: 'databases', label: 'Actual databases or sources recorded', recorded: has('search_databases') },
    { id: 'queries', label: 'Exact search strings recorded', recorded: has('search_strings') },
    { id: 'date', label: 'Date of executed search recorded', recorded: validDate },
    { id: 'criteria', label: 'Inclusion and exclusion criteria recorded', recorded: has('inclusion_criteria') && has('exclusion_criteria') },
    { id: 'limitations', label: 'Method limitations and deviations documented', recorded: has('methods_notes') },
  ];
  const screenings = Array.isArray(protocol?.screening) ? protocol.screening : [];
  const warnings = [];
  if (searchDate && !validDate) warnings.push('Recorded search date is not a valid calendar date.');
  const exclusionReasons = [];
  const ids = new Set();
  const validLog = (protocol?.screening === undefined || Array.isArray(protocol.screening)) && screenings.length <= REVIEW_SCREENING_LIMIT && Array.from(screenings).every(row => {
    const id = row?.paper_id;
    if (!row || typeof row !== 'object' || Array.isArray(row) || typeof id !== 'string' || !id || id.length > 150 || id !== id.trim() || ids.has(id) || !['include', 'exclude', 'undecided'].includes(row?.decision) || (row.reason !== undefined && (typeof row.reason !== 'string' || row.reason.length > 500))) return false;
    ids.add(id);
    return true;
  });
  if (!validLog) warnings.push('Invalid or duplicate screening entries; screening decision and exclusion-reason totals are unavailable.');
  const decisions = validLog ? screenings.filter(row => row.decision === 'include' || row.decision === 'exclude') : [];
  const excludedWithoutReason = validLog ? screenings.filter(row => row.decision === 'exclude' && !(typeof row.reason === 'string' && row.reason.trim())).length : 0;
  if (validLog) {
    const reasons = new Map();
    for (const row of screenings) {
      if (row.decision !== 'exclude' || typeof row.reason !== 'string' || !row.reason.trim()) continue;
      const reason = row.reason.trim();
      reasons.set(reason, (reasons.get(reason) || 0) + 1);
    }
    for (const [reason, count] of reasons) exclusionReasons.push({ reason, count });
    exclusionReasons.sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
  }
  const olderPapersRemain = typeof hasMoreLibraryPapers === 'boolean'
    ? hasMoreLibraryPapers
    : libraryRowsShown >= listLimit;
  if (olderPapersRemain) warnings.push('Older saved publications remain unloaded; screening may omit them.');
  if (excludedWithoutReason) warnings.push('Some excluded records are missing a researcher-authored reason.');
  if (validLog && !decisions.length) warnings.push('No include or exclude decisions have been documented.');
  return {
    entries,
    recorded: entries.filter(entry => entry.recorded).length,
    requiredDocumentation: entries.length,
    screenedDecisions: decisions.length,
    screeningTotalsAvailable: validLog,
    warnings,
    exclusionReasons,
    exclusionReasonsAvailable: validLog,
    exclusionsWithoutReason: excludedWithoutReason,
    note: 'Documentation inventory only. This does not establish review completeness, reproducibility, evidence quality, or PRISMA compliance.',
  };
}
