// The analysis prompt emits individual canonical [P1] or [Researcher 1]
// identifiers. Do not silently skip a malformed citation next to a valid one.
function availableCount(value, maximum) {
  return Number.isSafeInteger(value) && value >= 0 ? Math.min(value, maximum) : 0;
}

function sourceLike(raw) {
  // Probe common Unicode lookalikes for detection only. The original,
  // unmodified token still has to satisfy the canonical identifier grammar.
  const probe = raw.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/\u2212/g, '-').trim();
  return /^(?:Researcher|Institution|P|R|I|F)\s*(?:[+-]\s*)?\p{Nd}/iu.test(probe);
}

// Explicit isotope labels can be ordinary scientific bracketed prose rather
// than signed source numbers. Limit this exception to plain annotations
// with an element symbol, mass number and an isotope/tracer descriptor.
function isotopeAnnotation(raw) {
  return /^[PIF][-\u2212][1-9]\d*\s+(?:isotope|radioisotope|tracer|radiotracer)(?:\s+[\p{L}-]+)*$/u.test(raw.trim());
}

function citedEvidence(text, counts = {}, allowResearchers = false) {
  if (typeof text !== 'string' || !text.trim()) return false;
  let found = false;
  // Start at source-like opening brackets, not just already-well-formed
  // bracket pairs: an invalid multiline, nested or unterminated token must
  // not be silently skipped because a separate valid citation is present.
  // Consume each bracket prefix once, stopping at the first next bracket.
  // Nested and unterminated source-shaped prefixes therefore fail closed.
  // Include all single-character NFKC square-bracket variants for detection,
  // but accept citation identifiers only between the original ASCII brackets.
  const closingBracket = { '[': ']', '［': '］', '﹇': '﹈' };
  for (const opening of text.matchAll(/([\[［﹇])([^\[\]［］﹇﹈]*)/g)) {
    const raw = opening[2];
    const close = text[opening.index + opening[0].length];
    if (close === closingBracket[opening[1]] && isotopeAnnotation(raw)) continue;
    if (!sourceLike(raw)) continue;
    if (opening[1] !== '[' || close !== ']') return false;
    const match = /^(P|Researcher )([1-9]\d*)$/.exec(raw);
    if (!match || match[0] !== raw) return false;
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
