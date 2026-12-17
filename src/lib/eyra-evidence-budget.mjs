// EYRA receives source-linked excerpts, not unbounded provider metadata.
// Bound only *retrieved* context; the researcher's actual question is neither
// shortened nor rewritten. IDs stay aligned with the displayed paper order.
const MAX_PAPERS = 12;
const MAX_RESEARCHERS = 6;
const MAX_INSTITUTIONS = 4;
export const EYRA_GENERATED_PROMPT_LIMIT = 20_000;

function asText(value, limit) {
  if (value === null || value === undefined) return '';
  const text = typeof value === 'string' ? value
    : typeof value === 'number' && Number.isFinite(value) ? String(value)
    : Array.isArray(value) ? value.map(item => typeof item === 'string' ? item : '').join(', ')
    : '';
  return text.replace(/\s+/g, ' ').trim().slice(0, limit);
}

export function exactEvidenceSourceUrl(value) {
  // A bounded source pointer must not be a truncated URL or a coerced value.
  // Never send embedded userinfo or ambiguous whitespace/backslash spellings.
  if (typeof value !== 'string' || value.length > 180
    || /[\s\\]/u.test(value) || !/^https:\/\/[^/?#]/i.test(value)
    || Array.from(value).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname && !url.username && !url.password
      ? value : '';
  } catch {
    return '';
  }
}

function sourceUrl(value) {
  return exactEvidenceSourceUrl(value) || 'Not provided';
}

export function buildEyraAnalysisEvidence(papers = [], researchers = [], institutions = []) {
  const selectedPapers = (Array.isArray(papers) ? papers : []).slice(0, MAX_PAPERS);
  const selectedResearchers = (Array.isArray(researchers) ? researchers : []).slice(0, MAX_RESEARCHERS);
  const selectedInstitutions = (Array.isArray(institutions) ? institutions : []).slice(0, MAX_INSTITUTIONS);
  const paperContext = selectedPapers.map((p, i) => {
    const paper = p && typeof p === 'object' ? p : {};
    const indexedBy = asText(paper.indexed_by, 60) || 'not supplied';
    const full = `[P${i + 1}] "${asText(paper.title, 140) || 'Untitled'}" by ${asText(paper.authors, 75) || 'Unknown'} (${asText(paper.year, 8) || 'n/a'}) — ${asText(paper.cited_by_count, 12) || '0'} citations — Index: ${asText(paper.source_index || paper.source, 45) || 'not supplied'} — Co-indexed by: ${indexedBy} (one publication, not independent studies) — Abstract source: ${asText(paper.summary_source, 35) || 'not supplied'} — Metadata conflict: ${paper.metadata_conflict ? 'YES; verify source' : 'not detected; not independently verified'} — Type: ${asText(paper.discovery_category, 40) || 'not supplied'} — Record: ${sourceUrl(paper.url)}\nAbstract excerpt: ${asText(paper.summary, 180) || 'Not available'}`;
    if (full.length <= 880) return full;
    // For an unusually metadata-heavy record, retain its citation ID,
    // source identity, URL and abstract. Trim optional metadata rather than
    // silently removing a source or truncating the user's research question.
    return `[P${i + 1}] "${asText(paper.title, 120) || 'Untitled'}" by ${asText(paper.authors, 70) || 'Unknown'} (${asText(paper.year, 8) || 'n/a'}) — Index: ${asText(paper.source_index || paper.source, 45) || 'not supplied'} — Co-indexed (one publication, not independent studies) — Metadata conflict: ${paper.metadata_conflict ? 'YES' : 'not detected; not independently verified'} — Record: ${sourceUrl(paper.url)}\nAbstract excerpt: ${asText(paper.summary, 180) || 'Not available'}`;
  }).join('\n\n');
  const researcherContext = selectedResearchers.map((r, i) => {
    const person = r && typeof r === 'object' ? r : {};
    return `[Researcher ${i + 1}] ${asText(person.name, 70) || 'Unnamed'} — ${asText(person.institution, 75) || 'Institution unknown'} — ${asText(person.works_count, 12) || 'n/a'} works, ${asText(person.citation_count, 12) || 'n/a'} citations — Areas: ${asText(person.research_areas, 100) || 'not supplied'}`;
  }).join('\n');
  const institutionContext = selectedInstitutions.map((inst, i) => {
    const institution = inst && typeof inst === 'object' ? inst : {};
    return `[Institution ${i + 1}] ${asText(institution.name, 85) || 'Unnamed'} (${asText(institution.country, 40) || 'unknown country'}) — ${asText(institution.works_count, 12) || 'n/a'} works, ${asText(institution.cited_by_count, 12) || 'n/a'} citations`;
  }).join('\n');
  const contextSize = paperContext.length + researcherContext.length + institutionContext.length;
  if (contextSize > 14_000) throw new Error('EYRA evidence context exceeds its bounded safety budget.');
  return { paperContext, researcherContext, institutionContext, paperCount: selectedPapers.length };
}

// The verification gate and reviewer must use exactly the same excerpt.
export function reviewAbstractExcerpt(paper) {
  return typeof paper?.summary === 'string' ? paper.summary.trim().slice(0, 260) : '';
}

export function isReviewableClaimInput(claim) {
  return typeof claim?.claim === 'string' && Boolean(claim.claim.trim()) && claim.claim.length <= 450
    && typeof claim.evidence === 'string' && claim.evidence.length <= 250 && /\[P[1-9]\d*\]/.test(claim.evidence);
}

// A matching excerpt cannot validate a claim that also cites a nonexistent
// or noncanonical paper ID. Keep review semantics abstract-level only.
function paperReferences(text) {
  return typeof text === 'string' ? [...text.matchAll(/\[([^\[\]\r\n]*)\]/g)]
    .map(([, raw]) => raw)
    .filter(raw => /^P\s*\d/i.test(raw.trim())) : [];
}

export function referencesAreInSample(evidence, sample) {
  if (typeof evidence !== 'string' || !Array.isArray(sample)) return false;
  const references = paperReferences(evidence);
  return references.length > 0 && references.every(raw => {
    const match = /^P([1-9]\d*)$/.exec(raw);
    if (!match) return false;
    const index = Number(match[1]);
    return Number.isSafeInteger(index) && index <= sample.length
      && sample[index - 1] !== null && typeof sample[index - 1] === 'object'
      && !Array.isArray(sample[index - 1]);
  });
}

// The displayed claim may not introduce paper citations absent from its
// reviewed evidence. This validates identity, not scientific entailment.
export function claimReferencesMatchEvidence(claim, sample) {
  if (!referencesAreInSample(claim?.evidence, sample)) return false;
  const declared = new Set(paperReferences(claim.evidence));
  return paperReferences(claim.claim).every(ref => declared.has(ref));
}

export function buildEyraReviewEvidence(papers = [], claims = []) {
  const sample = (Array.isArray(papers) ? papers : []).slice(0, MAX_PAPERS);
  const snippets = sample.map((paper, i) =>
    `[P${i + 1}] Title: ${asText(paper?.title, 180) || 'Untitled'}\nAbstract excerpt: ${reviewAbstractExcerpt(paper) || 'Unavailable'}`
  ).join('\n\n');
  // Keep the review bounded, but reserve a slot for each available claim kind.
  // Invalid and repeated identifiers must not consume the review budget.
  const validClaims = [];
  const seen = new Set();
  const firstByKind = new Map();
  for (const claim of Array.isArray(claims) ? claims : []) {
    if (typeof claim?.id !== 'string' || !/^[FTG]\d+$/.test(claim.id) || seen.has(claim.id) || !isReviewableClaimInput(claim) || !claimReferencesMatchEvidence(claim, sample)) continue;
    seen.add(claim.id);
    validClaims.push(claim);
    if (!firstByKind.has(claim.id[0])) firstByKind.set(claim.id[0], claim.id);
  }
  const selectedIds = new Set(firstByKind.values());
  for (const claim of validClaims) {
    if (selectedIds.size >= 12) break;
    selectedIds.add(claim.id);
  }
  const safeClaims = validClaims.filter(claim => selectedIds.has(claim.id))
    .map(claim => ({
      id: claim.id,
      claim: claim.claim,
      evidence: claim.evidence,
    }));
  return { snippets, claimsJson: JSON.stringify(safeClaims), reviewedCandidates: safeClaims.length, reviewedClaimIds: safeClaims.map(claim => claim.id) };
}

/** A reviewer cannot certify a claim that was not submitted for review. */
export function filterEyraSubmittedReviews(reviews, reviewedClaimIds) {
  if (!Array.isArray(reviews) || !Array.isArray(reviewedClaimIds)) return [];
  const submittedIds = new Set(reviewedClaimIds);
  return reviews.filter(review => typeof review?.claim_id === 'string' && submittedIds.has(review.claim_id));
}

export function assertEyraGeneratedPromptWithinBudget(prompt) {
  if (typeof prompt !== 'string' || prompt.length > EYRA_GENERATED_PROMPT_LIMIT) {
    throw new Error('EYRA source excerpts exceeded the analysis budget. Narrow the evidence selection and retry.');
  }
  return prompt;
}
