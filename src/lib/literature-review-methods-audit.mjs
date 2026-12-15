/**
 * A documentation inventory, not a quality score, reporting guideline
 * certification or a claim that a review is exhaustive.
 * @param {{libraryRowsShown?: number, listLimit?: number, hasMoreLibraryPapers?: boolean}} options
 */
export function auditReviewMethods(protocol = {}, options = {}) {
  const { libraryRowsShown = 0, listLimit = 100, hasMoreLibraryPapers } = options;
  const has = key => typeof protocol?.[key] === 'string' && protocol[key].trim().length > 0;
  const entries = [
    { id: 'question', label: 'Research question recorded', recorded: has('question') },
    { id: 'databases', label: 'Actual databases or sources recorded', recorded: has('search_databases') },
    { id: 'queries', label: 'Exact search strings recorded', recorded: has('search_strings') },
    { id: 'date', label: 'Date of executed search recorded', recorded: has('search_date') },
    { id: 'criteria', label: 'Inclusion and exclusion criteria recorded', recorded: has('inclusion_criteria') && has('exclusion_criteria') },
    { id: 'limitations', label: 'Method limitations and deviations documented', recorded: has('methods_notes') },
  ];
  const screenings = Array.isArray(protocol?.screening) ? protocol.screening : [];
  const decisions = screenings.filter(row => row?.decision === 'include' || row?.decision === 'exclude');
  const excludedWithoutReason = screenings.filter(row => row?.decision === 'exclude' && !String(row?.reason || '').trim()).length;
  const warnings = [];
  const exclusionReasons = [];
  const ids = new Set();
  const validLog = screenings.every(row => {
    const id = row?.paper_id;
    if (typeof id !== 'string' || !id || id !== id.trim() || ids.has(id) || !['include', 'exclude', 'undecided'].includes(row?.decision)) return false;
    ids.add(id);
    return true;
  });
  if (!validLog) warnings.push('Invalid or duplicate screening entries; exclusion-reason totals are unavailable.');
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
  if (!decisions.length) warnings.push('No include or exclude decisions have been documented.');
  return {
    entries,
    recorded: entries.filter(entry => entry.recorded).length,
    requiredDocumentation: entries.length,
    screenedDecisions: decisions.length,
    warnings,
    exclusionReasons,
    exclusionReasonsAvailable: validLog,
    exclusionsWithoutReason: excludedWithoutReason,
    note: 'Documentation inventory only. This does not establish review completeness, reproducibility, evidence quality, or PRISMA compliance.',
  };
}
