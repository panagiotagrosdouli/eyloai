import { reviewAbstractExcerpt, isReviewableClaimInput } from './eyra-evidence-budget.mjs';

/**
 * Evidence review is a conservative, AI-assisted abstract-level check.
 * It does NOT establish scientific truth or substitute for reading full papers.
 * The model may propose verdicts, but only literal excerpts from cited source
 * abstracts can pass this deterministic post-processing gate.
 */
const MAX_PAPERS = 12;
const MIN_QUOTE_LENGTH = 20;

function safeEvidenceUrl(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

// A matching excerpt cannot validate a claim that also cites a nonexistent
// or noncanonical paper ID. Keep review semantics abstract-level only.
function referencesAreInSample(evidence, sample) {
  const references = [...evidence.matchAll(/\[P(\d+)\]/g)];
  return references.length > 0 && references.every(([, digits]) => {
    const index = Number(digits);
    return Number.isSafeInteger(index) && index >= 1 && String(index) === digits
      && index <= sample.length && sample[index - 1] !== null
      && typeof sample[index - 1] === 'object' && !Array.isArray(sample[index - 1]);
  });
}

/** @param {unknown} value @returns {Record<string, unknown>} */
function analysisRecord(value) {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? /** @type {Record<string, unknown>} */ (value) : {};
}

export function reviewableClaims(analysis = {}) {
  const record = analysisRecord(analysis);
  const result = [];
  for (const [field, contentField, prefix] of [
    ['key_findings', 'finding', 'F'],
    ['trends', 'description', 'T'],
  ]) {
    const rawItems = record[field];
    const items = Array.isArray(rawItems) ? rawItems : [];
    items.forEach((item, index) => {
      if (!item || typeof item[contentField] !== 'string' || !item[contentField].trim()) return;
      // Only claims with an actual paper reference are reviewable against paper abstracts.
      if (typeof item.evidence !== 'string' || !/\[P[1-9]\d*\]/.test(item.evidence)) return;
      result.push({
        id: prefix + index,
        claim: item[contentField],
        evidence: item.evidence,
      });
    });
  }
  // Candidate research gaps are especially prone to overclaiming from a small
  // retrieval sample. Require the same cited-abstract review as other claims.
  const gaps = Array.isArray(record.research_gaps) ? record.research_gaps : [];
  gaps.forEach((gap, index) => {
    if (typeof gap !== 'string' || !gap.trim() || !/\[P[1-9]\d*\]/.test(gap)) return;
    result.push({ id: 'G' + index, claim: gap, evidence: gap });
  });
  return result;
}

export function selectExcerptSupportedClaims(analysis = {}, reviews, papers = []) {
  const record = analysisRecord(analysis);
  const paperSample = (Array.isArray(papers) ? papers : []).slice(0, MAX_PAPERS);
  const candidates = reviewableClaims(record);
  const byId = new Map(candidates.map(claim => [claim.id, claim]));
  const accepted = new Map();
  const disputed = new Set();

  for (const review of Array.isArray(reviews) ? reviews : []) {
    if (!review || typeof review !== 'object' || !['supported', 'contradicted'].includes(review.verdict)) continue;
    const original = byId.get(review.claim_id);
    if (!original || !isReviewableClaimInput(original) || typeof review.source_id !== 'string' || typeof review.quote !== 'string') continue;
    if (!referencesAreInSample(original.evidence, paperSample)) continue;
    const sourceMatch = /^P([1-9]\d*)$/.exec(review.source_id);
    if (!sourceMatch) continue;
    const sourceNumber = Number(sourceMatch[1]);
    const paper = paperSample[sourceNumber - 1];
    if (!paper || typeof paper.summary !== 'string') continue;
    const reference = '[P' + sourceNumber + ']';
    if (!original.evidence.includes(reference)) continue;
    const quote = review.quote.trim();
    const abstractText = reviewAbstractExcerpt(paper);
    if (quote.length < MIN_QUOTE_LENGTH || quote.length > 260 || !abstractText.includes(quote)) continue;

    if (review.verdict === 'contradicted') {
      disputed.add(review.claim_id);
      continue;
    }
    if (accepted.has(review.claim_id)) continue;
    accepted.set(review.claim_id, {
      source_id: reference,
      source_url: safeEvidenceUrl(paper.url),
      source_excerpt: quote,
      evidence_review_label: 'AI-reviewed excerpt (not independent verification)',
    });
  }

  for (const id of disputed) accepted.delete(id);

  const filter = (field, prefix) => {
    const rawItems = record[field];
    return (Array.isArray(rawItems) ? rawItems : []).flatMap((item, index) => {
      const finding = accepted.get(prefix + index);
      return finding ? [{ ...item, ...finding }] : [];
    });
  };

  return {
    key_findings: filter('key_findings', 'F'),
    trends: filter('trends', 'T'),
    research_gaps: (Array.isArray(record.research_gaps) ? record.research_gaps : [])
      .filter((gap, index) => typeof gap === 'string' && accepted.has('G' + index)),
    evidence_review: {
      status: 'model_assessed',
      claims_checked: candidates.length,
      claims_retained: accepted.size,
      claims_with_conflicting_evidence: disputed.size,
      claims_without_accepted_excerpt: candidates.length - accepted.size - disputed.size,
      limitation: 'Source excerpts were checked against the exact bounded abstract excerpts supplied to the model. Claims exceeding the review input limits are not retained; this is not peer review or independent scientific verification.',
    },
  };
}
