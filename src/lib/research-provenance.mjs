// The analysis prompt emits individual canonical [P1] or [Researcher 1]
// identifiers. Do not silently skip a malformed citation next to a valid one.
function availableCount(value, maximum) {
  return Number.isSafeInteger(value) && value >= 0 ? Math.min(value, maximum) : 0;
}
function citedEvidence(text, counts = {}, allowResearchers = false) {
  if (typeof text !== 'string' || !text.trim()) return false;
  let found = false;
  for (const [, raw] of text.matchAll(/\[([^\[\]\r\n]*)\]/g)) {
    const token = raw.trim();
    // Ordinary bracketed prose is not a citation. Recognize source-like
    // tokens even if spacing, zero padding, ranges or groups are malformed.
    if (!/^(?:P|R|I|F|Researcher|Institution)\s*\d/i.test(token)) continue;
    const match = /^(P|Researcher )([1-9]\d*)$/.exec(raw);
    if (!match) return false;
    const index = Number(match[2]);
    if (!Number.isSafeInteger(index)) return false;
    if (match[1] === 'P') {
      if (index > availableCount(counts.paperCount, 12)) return false;
    } else if (!allowResearchers || index > availableCount(counts.researcherCount, 6)) return false;
    found = true;
  }
  return found;
}

/** Keep explicitly cited gap hypotheses; citation identity is not proof of a gap. */
export function traceableGapHypotheses(gaps, paperCount) {
  if (!Array.isArray(gaps)) return [];
  return gaps.filter(gap => citedEvidence(gap, { paperCount }));
}

/** Keep structured EYRA claims only when every cited source exists in its prompt context. */
export function filterUnsupportedEvidenceClaims(analysis, counts = {}) {
  if (!analysis || typeof analysis !== 'object' || Array.isArray(analysis)) return {};
  const citedItems = (items, allowResearchers = false) => Array.isArray(items)
    ? items.filter(item => item && typeof item === 'object'
      && citedEvidence(item.evidence, counts, allowResearchers))
    : [];

  return {
    ...analysis,
    key_findings: citedItems(analysis.key_findings, true),
    trends: citedItems(analysis.trends),
    suggested_roles: citedItems(analysis.suggested_roles, true),
    research_gaps: traceableGapHypotheses(analysis.research_gaps, counts.paperCount),
  };
}
