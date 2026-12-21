import { safeResearchSourceUrl } from './research-source-url.mjs';

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'have',
  'in', 'is', 'it', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'was', 'were',
  'with', 'increase', 'increases', 'decrease', 'decreases', 'reduce', 'reduces', 'percent', 'percentage', 'not',
]);

export function normalizeClaimText(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 2000) : '';
}

function tokens(value) {
  const words = String(value || '').normalize('NFC').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}-]{2,}/gu) || [];
  return new Set(words.filter(word => /\p{L}/u.test(word) && !STOP_WORDS.has(word)));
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
  const doi = safeResearchSourceUrl({ doi: source.doi }).replace('https://doi.org/', '');
  const url = safeResearchSourceUrl({ url: source.url });
  const title = typeof source.title === 'string' ? source.title.trim() : '';
  return {
    id: String(source.id || ''),
    doi,
    url,
    title: title || 'Untitled source',
    year: /^\d{4}$/.test(String(source.year)) ? Number(source.year) : null,
    revision: typeof source.updated_date === 'string' ? source.updated_date : null,
  };
}

function evidenceQuality(source, text, metadata) {
  let score = 0;
  const indicators = [];
  if (metadata.doi) { score += 3; indicators.push('doi'); }
  if (metadata.url) { score += 2; indicators.push('url'); }
  if (metadata.year) { score += 1; indicators.push('year'); }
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
  const units = { '%': 'percent', percentage: 'percent', seconds: 'second', minutes: 'minute', hours: 'hour', days: 'day' };
  return [...String(text).matchAll(/(?<![\w.])([+\-\u2212]?\d+(?:\.\d+)?)(?:\s*(%|(?:percent|percentage|fold|times|mg|g|kg|ms|seconds?|minutes?|hours?|days?)\b)|\b)/gi)]
    .map(match => {
      const unit = (match[2] || '').toLowerCase();
      return { value: Number(match[1].replace('\u2212', '-')), unit: units[unit] || unit };
    }).filter(item => Number.isFinite(item.value));
}

function quantitativeStatus(claimValues, sourceValues, sawNumbers) {
  if (!claimValues.length) return { status: 'not_applicable', detail: 'No explicit quantitative expression detected.', claim_values: [], source_values: [] };
  if (!sawNumbers) return { status: 'not_verifiable', detail: 'The claim contains numbers, but no numbers were found in topically related text.', claim_values: claimValues, source_values: [] };
  const matching = claimValues.filter(claimValue =>
    sourceValues.some(sourceValue => sourceValue.value === claimValue.value
      && claimValue.unit === sourceValue.unit));
  return matching.length
    ? { status: 'numbers_found', detail: 'Some claimed and source numbers match; units, denominators and source claims still require manual verification.', claim_values: claimValues, source_values: sourceValues }
    : { status: 'numbers_differ', detail: 'Extracted claim and source numbers differ or lack comparable units; do not interpret this as source support.', claim_values: claimValues, source_values: sourceValues };
}

export function inspectScientificClaim(claim, sources = []) {
  const text = normalizeClaimText(claim);
  if (text.length < 8) {
    return { ok: false, status: 'invalid', claim: text, evidence: [], checks: [{ id: 'claim', status: 'needs_review', detail: 'Enter a claim of at least 8 characters.' }], uncertainty: 'high' };
  }

  if (sources.length > 12) {
    return { ok: false, status: 'invalid', claim: text, evidence: [], checks: [{ id: 'selection', status: 'needs_review', detail: 'Select at most 12 sources.' }], uncertainty: 'high' };
  }
  const claimTokens = tokens(text);
  const claimValues = quantitativeExpressions(text);
  const comparedValues = [];
  let sawNumbers = false;
  const evidence = sources.filter(source => source && typeof source === 'object').map(source => {
    const fullText = sourceText(source);
    const score = overlap(claimTokens, tokens(fullText));
    const metadata = provenance(source);
    const quality = evidenceQuality(source, fullText, metadata);
    // Compare the entire text, but persist only matching quantities and their source IDs.
    const values = claimValues.length ? quantitativeExpressions(fullText) : [];
    const matches = claimValues.filter(c => values.some(v => v.value === c.value && v.unit === c.unit));
    if (values.length && score >= 0.08) {
      sawNumbers = true;
      for (const match of matches) {
        comparedValues.push({ ...match, source_id: metadata.id });
      }
    }
    return {
      ...metadata,
      matched_values: score >= 0.08 ? matches : [],
      text_fields: ['title', 'abstract', 'summary', 'text', 'findings'].filter(field => typeof source[field] === 'string' && source[field].trim()),
      overlap: Number(score.toFixed(3)),
      quality,
      contradiction: score >= 0.08 ? contradictionStatus(text, fullText) : 'unclear',
      text_available: Boolean(fullText.trim()),
    };
  });
  const ranked = evidence.slice().sort((left, right) => right.overlap - left.overlap || right.quality.score - left.quality.score);
  const best = Math.max(0, ...ranked.map(item => item.overlap));
  const contradictions = ranked.filter(item => item.contradiction === 'potential_contradiction');
  const quantitative = quantitativeStatus(claimValues, comparedValues, sawNumbers);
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
  checks.push({ id: 'citation_provenance', status: evidence.length && evidence.every(item => item.doi || item.url) ? 'identified' : 'incomplete', detail: 'A DOI or URL should be independently verified; a saved title or identifier is not sufficient citation provenance.' });

  const lowQuality = !evidence.some(item => item.overlap >= 0.22 && item.quality.level !== 'low');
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

// Postgres JSONB may reorder object keys, but source ordering and values must survive.
function sameReport(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object'
    || Array.isArray(left) !== Array.isArray(right)) return false;
  const keys = Object.keys(right);
  return Object.keys(left).length === keys.length
    && keys.every(key => Object.hasOwn(left, key) && sameReport(left[key], right[key]));
}

export function verifyScientificClaimSave(saved, projectId, ownerId, report) {
  return Boolean(ownerId && projectId && report?.claim && report?.status
    && saved?.id === projectId && saved.user_id === ownerId
    && sameReport(saved.claim_inspector, report));
}
