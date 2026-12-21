const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'have',
  'in', 'is', 'it', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'was', 'were',
  'with',
]);

export const MAX_CLAIM_SOURCES = 12;

export function normalizeClaimText(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 2000) : '';
}

function tokens(value) {
  const words = String(value || '').toLowerCase().match(/[a-z0-9][a-z0-9-]{2,}/g) || [];
  return new Set(words.filter(word => !STOP_WORDS.has(word)));
}

function overlap(claimTokens, sourceTokens) {
  if (!claimTokens.size || !sourceTokens.size) return 0;
  let matches = 0;
  for (const token of claimTokens) if (sourceTokens.has(token)) matches += 1;
  return matches / claimTokens.size;
}

function sourceText(source) {
  return [source.title, source.abstract, source.summary, source.text, source.findings].filter(Boolean).join(' ');
}

function provenance(source) {
  const doi = typeof source.doi === 'string' ? source.doi.trim() : '';
  const url = typeof source.url === 'string' ? source.url.trim() : '';
  const title = typeof source.title === 'string' ? source.title.trim() : '';
  return {
    id: String(source.id || ''),
    doi,
    url,
    title: title || 'Untitled source',
    year: source.year ?? null,
  };
}

function evidenceQuality(source) {
  const text = sourceText(source);
  let score = 0;
  const indicators = [];
  if (String(source.doi || '').trim()) { score += 3; indicators.push('doi'); }
  if (String(source.url || '').trim()) { score += 2; indicators.push('url'); }
  if (String(source.year || '').trim()) { score += 1; indicators.push('year'); }
  if (text.length >= 120) { score += 2; indicators.push('substantive_text'); }
  if (source.peer_reviewed === true) { score += 2; indicators.push('peer_reviewed'); }
  if (source.full_text_available === true) { score += 1; indicators.push('full_text'); }
  return { score: Math.min(score, 10), level: score >= 7 ? 'high' : score >= 4 ? 'medium' : 'low', indicators };
}

const NEGATIONS = /\b(no|not|none|lack|lack of|opposite|contradict|contrary|fails?|does not|doesn't|cannot|can't|decrease|decreases|reduce|reduces)\b/i;
const POSITIVE_QUANT = /\b(increase|increases|improve|improves|higher|more|positive|associated with)\b/i;

function contradictionStatus(claim, sourceTextValue) {
  const claimNegative = NEGATIONS.test(claim);
  const sourceNegative = NEGATIONS.test(sourceTextValue);
  const claimPositive = POSITIVE_QUANT.test(claim);
  const sourcePositive = POSITIVE_QUANT.test(sourceTextValue);
  if ((claimNegative && sourcePositive) || (claimPositive && sourceNegative) ||
      ((/\bincrease/i.test(claim) && /\bdecrease/i.test(sourceTextValue)))) return 'potential_contradiction';
  if ((claimNegative && sourceNegative) || (claimPositive && sourcePositive)) return 'potential_agreement';
  return 'unclear';
}

function quantitativeExpressions(text) {
  return [...String(text).matchAll(/\b(\d+(?:\.\d+)?)\s*(%|percent|percentage|fold|times|mg|g|kg|ms|seconds?|minutes?|hours?|days?)?\b/gi)]
    .map(match => ({ value: Number(match[1]), unit: (match[2] || '').toLowerCase() }));
}

function quantitativeStatus(claim, sourceTextValue) {
  const claimValues = quantitativeExpressions(claim);
  const sourceValues = quantitativeExpressions(sourceTextValue);
  if (!claimValues.length) return { status: 'not_applicable', detail: 'No explicit quantitative expression detected.', claim_values: [], source_values: [] };
  if (!sourceValues.length) return { status: 'not_verifiable', detail: 'The claim contains numbers, but selected source text contains no extracted numbers.', claim_values: claimValues, source_values: [] };
  const matching = claimValues.filter(claimValue =>
    sourceValues.some(sourceValue => sourceValue.value === claimValue.value
      && (!claimValue.unit || !sourceValue.unit || claimValue.unit === sourceValue.unit)));
  return matching.length
    ? { status: 'numbers_found', detail: 'Some claimed and source numbers match; units, denominators and source claims still require manual verification.', claim_values: claimValues, source_values: sourceValues }
    : { status: 'numbers_differ', detail: 'Extracted claim and source numbers differ or lack comparable units; do not interpret this as source support.', claim_values: claimValues, source_values: sourceValues };
}

export function inspectScientificClaim(claim, sources = []) {
  const text = normalizeClaimText(claim);
  if (text.length < 8) {
    return { ok: false, status: 'invalid', claim: text, evidence: [], checks: [{ id: 'claim', status: 'needs_review', detail: 'Enter a claim of at least 8 characters.' }], uncertainty: 'high' };
  }

  const claimTokens = tokens(text);
  const evidence = sources.filter(source => source && typeof source === 'object').slice(0, MAX_CLAIM_SOURCES).map(source => {
    const fullText = sourceText(source);
    const score = overlap(claimTokens, tokens(fullText));
    const quality = evidenceQuality(source);
    return {
      ...source,
      ...provenance(source),
      overlap: Number(score.toFixed(3)),
      quality,
      contradiction: contradictionStatus(text, fullText),
      text_available: Boolean(fullText.trim()),
    };
  });
  const ranked = evidence.slice().sort((left, right) => (right.overlap + right.quality.score / 20) - (left.overlap + left.quality.score / 20));
  const best = ranked[0]?.overlap || 0;
  const contradictions = ranked.filter(item => item.contradiction === 'potential_contradiction');
  const quantitative = quantitativeStatus(text, ranked.map(item => [item.title, item.abstract, item.summary, item.text, item.findings].filter(Boolean).join(' ')).join('\n'));
  const causal = /\b(cause|causes|caused|because|results in|leads to|reduces|increases)\b/i.test(text);
  const checks = [];

  if (!evidence.length) checks.push({ id: 'source_coverage', status: 'insufficient', detail: 'No selected sources are available for comparison.' });
  else if (best < 0.08) checks.push({ id: 'source_coverage', status: 'not_found', detail: 'No selected source has enough topical overlap for a source-consistency check.' });
  else if (best < 0.22) checks.push({ id: 'source_coverage', status: 'partial', detail: 'Selected sources overlap partially; inspect the original source text before attributing support.' });
  else checks.push({ id: 'source_coverage', status: 'limited_alignment', detail: 'Selected sources have topical alignment; this is not proof of scientific claim support.' });

  checks.push(causal
    ? { id: 'causality', status: 'needs_review', detail: 'Causal language requires design, assumptions and confounding assessment; source overlap does not establish causation.' }
    : { id: 'causality', status: 'not_applicable', detail: 'No explicit causal language detected.' });
  checks.push({ id: 'quantitative', status: quantitative.status, detail: quantitative.detail });
  checks.push(contradictions.length
    ? { id: 'contradictions', status: 'potential_contradictions', detail: `${contradictions.length} source(s) may contradict or differ directionally; inspect original text.` }
    : { id: 'contradictions', status: 'not_detected', detail: 'No directional contradiction detected automatically; absence is not evidence.' });
  checks.push({ id: 'citation_provenance', status: evidence.every(item => item.doi || item.url) ? 'identified' : 'incomplete', detail: 'A DOI or URL should be independently verified; a saved title or identifier is not sufficient citation provenance.' });

  const lowQuality = evidence.length && evidence.every(item => item.quality.level === 'low');
  let status = 'insufficient';
  if (evidence.length && best >= 0.22 && !lowQuality) status = contradictions.length ? 'conflicting_evidence' : 'limited_source_alignment';
  else if (evidence.length && best >= 0.08) status = contradictions.length ? 'conflicting_evidence' : 'partial';
  const uncertainty = !evidence.length || best < 0.08 || lowQuality ? 'high' : contradictions.length ? 'high' : 'medium';

  return {
    ok: true,
    status,
    claim: text,
    evidence: ranked,
    evidence_ids: evidence.map(item => item.id),
    checks,
    quantitative,
    uncertainty,
    reproducibility: {
      method: 'Deterministic token-overlap, heuristic direction, extracted-number and metadata-quality checks.',
      limitations: 'No full-text retrieval, peer-review adjudication, statistical extraction or external citation verification performed.',
      source_count: evidence.length,
    },
  };
}

// Compare JSON rather than object identity: database JSON omits undefined fields
// and may return object keys in a different order.
function canonicalJson(value) {
  return JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
    : item);
}

function hasConsistentEvidence(report) {
  const ids = report?.evidence_ids;
  const evidence = report?.evidence;
  return report?.ok === true && Array.isArray(ids) && Array.isArray(evidence)
    && ids.length <= MAX_CLAIM_SOURCES && ids.length === evidence.length
    && ids.every(id => typeof id === 'string' && id.length > 0)
    && new Set(ids).size === ids.length
    && new Set(evidence.map(item => item?.id)).size === ids.length
    && evidence.every(item => ids.includes(item?.id))
    && report.reproducibility?.source_count === ids.length;
}

export function claimReportMatchesInputs(report, claim, sources) {
  if (!hasConsistentEvidence(report) || normalizeClaimText(claim) !== report.claim
    || sources.length > MAX_CLAIM_SOURCES
    || canonicalJson(sources.map(source => source.id)) !== canonicalJson(report.evidence_ids)) return false;
  const analysis = { ...report };
  delete analysis.generated_at;
  return canonicalJson(analysis) === canonicalJson(inspectScientificClaim(claim, sources));
}

export function verifyScientificClaimSave(saved, projectId, ownerId, report) {
  return Boolean(saved?.id && String(saved.id) === String(projectId)
    && saved.user_id === ownerId && hasConsistentEvidence(report)
    && canonicalJson(saved.claim_inspector) === canonicalJson(report));
}
