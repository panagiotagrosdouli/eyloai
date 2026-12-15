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

function normalized(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function reviewableClaims(analysis = {}) {
  const result = [];
  for (const [field, contentField, prefix] of [
    ['key_findings', 'finding', 'F'],
    ['trends', 'description', 'T'],
  ]) {
    const items = Array.isArray(analysis[field]) ? analysis[field] : [];
    items.forEach((item, index) => {
      if (!item || typeof item[contentField] !== 'string' || !item[contentField].trim()) return;
      // Only claims with an actual paper reference are reviewable against paper abstracts.
      if (!/\[P\d+\]/.test(String(item.evidence || ''))) return;
      result.push({
        id: prefix + index,
        claim: item[contentField],
        evidence: item.evidence,
      });
    });
  }
  // Candidate research gaps are especially prone to overclaiming from a small
  // retrieval sample. Require the same cited-abstract review as other claims.
  const gaps = Array.isArray(analysis.research_gaps) ? analysis.research_gaps : [];
  gaps.forEach((gap, index) => {
    if (typeof gap !== 'string' || !gap.trim() || !/\[P\d+\]/.test(gap)) return;
    result.push({ id: 'G' + index, claim: gap, evidence: gap });
  });
  return result;
}

export function selectExcerptSupportedClaims(analysis = {}, reviews, papers = []) {
  const paperSample = (Array.isArray(papers) ? papers : []).slice(0, MAX_PAPERS);
  const candidates = reviewableClaims(analysis);
  const byId = new Map(candidates.map(claim => [claim.id, claim]));
  const accepted = new Map();
  const disputed = new Set();

  for (const review of Array.isArray(reviews) ? reviews : []) {
    if (!review || typeof review !== 'object' || !['supported', 'contradicted'].includes(review.verdict)) continue;
    const original = byId.get(review.claim_id);
    if (!original) continue;
    const sourceMatch = /^P([1-9]\d*)$/.exec(String(review.source_id || ''));
    if (!sourceMatch) continue;
    const sourceNumber = Number(sourceMatch[1]);
    const paper = paperSample[sourceNumber - 1];
    if (!paper || typeof paper.summary !== 'string') continue;
    const reference = '[P' + sourceNumber + ']';
    if (!original.evidence.includes(reference)) continue;
    const quote = String(review.quote || '').trim();
    const abstractText = normalized(paper.summary);
    const normalizedQuote = normalized(quote);
    if (normalizedQuote.length < MIN_QUOTE_LENGTH || !abstractText.includes(normalizedQuote)) continue;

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

  const filter = (field, prefix) => (Array.isArray(analysis[field]) ? analysis[field] : [])
    .flatMap((item, index) => {
      const finding = accepted.get(prefix + index);
      return finding ? [{ ...item, ...finding }] : [];
    });

  return {
    key_findings: filter('key_findings', 'F'),
    trends: filter('trends', 'T'),
    research_gaps: (Array.isArray(analysis.research_gaps) ? analysis.research_gaps : [])
      .filter((gap, index) => typeof gap === 'string' && accepted.has('G' + index)),
    evidence_review: {
      status: 'model_assessed',
      claims_checked: candidates.length,
      claims_retained: accepted.size,
      claims_with_conflicting_evidence: disputed.size,
      claims_without_accepted_excerpt: candidates.length - accepted.size - disputed.size,
      limitation: 'Source excerpts were checked against retrieved abstracts and assessed by a model; this is not peer review or independent scientific verification.',
    },
  };
}
