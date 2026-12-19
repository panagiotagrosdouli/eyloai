const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'have',
  'in', 'is', 'it', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'was', 'were',
  'with',
]);

export function normalizeClaimText(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 2000) : '';
}

function tokens(value) {
  return new Set(String(value || '').toLowerCase().match(/[a-z0-9][a-z0-9-]{2,}/g)?.filter(word => !STOP_WORDS.has(word)) || []);
}

function overlap(claimTokens, sourceTokens) {
  if (!claimTokens.size || !sourceTokens.size) return 0;
  let matches = 0;
  for (const token of claimTokens) if (sourceTokens.has(token)) matches += 1;
  return matches / claimTokens.size;
}

export function inspectScientificClaim(claim, sources = []) {
  const text = normalizeClaimText(claim);
  if (text.length < 8) {
    return { ok: false, status: 'invalid', claim: text, evidence: [], checks: [{ id: 'claim', status: 'needs_review', detail: 'Enter a claim of at least 8 characters.' }] };
  }

  const claimTokens = tokens(text);
  const evidence = sources.filter(source => source && typeof source === 'object').slice(0, 12).map(source => {
    const sourceText = [source.title, source.abstract, source.summary, source.text].filter(Boolean).join(' ');
    const score = overlap(claimTokens, tokens(sourceText));
    return {
      id: String(source.id || ''),
      title: typeof source.title === 'string' ? source.title : 'Untitled source',
      overlap: Number(score.toFixed(3)),
    };
  });
  const ranked = evidence.slice().sort((left, right) => right.overlap - left.overlap);
  const best = ranked[0]?.overlap || 0;
  const causal = /\b(cause|causes|caused|because|results in|leads to|reduces|increases)\b/i.test(text);
  const quantitative = /\b\d+(?:\.\d+)?%?\b/.test(text);
  const checks = [];

  if (!evidence.length) {
    checks.push({ id: 'source_coverage', status: 'insufficient', detail: 'No selected sources are available for comparison.' });
  } else if (best < 0.08) {
    checks.push({ id: 'source_coverage', status: 'not_found', detail: 'No selected source has enough topical overlap for a source-consistency check.' });
  } else if (best < 0.22) {
    checks.push({ id: 'source_coverage', status: 'partial', detail: 'Selected sources overlap partially; inspect source text before attributing support.' });
  } else {
    checks.push({ id: 'source_coverage', status: 'consistent', detail: 'At least one selected source has substantial topical overlap; this is not proof of claim support.' });
  }
  checks.push(causal
    ? { id: 'causality', status: 'needs_review', detail: 'The claim contains causal language; source correlation or association does not establish causation.' }
    : { id: 'causality', status: 'not_applicable', detail: 'No explicit causal language detected.' });
  checks.push(quantitative
    ? { id: 'quantitative', status: 'needs_review', detail: 'The claim contains a quantitative expression; verify numbers, units, denominator and source.' }
    : { id: 'quantitative', status: 'not_applicable', detail: 'No explicit quantitative expression detected.' });

  const status = !evidence.length || best < 0.08
    ? 'insufficient'
    : best < 0.22 ? 'partial' : 'source_consistent';
  return { ok: true, status, claim: text, evidence: ranked, checks, generated_at: null };
}

export function verifyScientificClaimSave(saved, projectId, ownerId, report) {
  return Boolean(saved?.id && String(saved.id) === String(projectId)
    && saved.user_id === ownerId
    && saved.claim_inspector?.claim === report.claim
    && saved.claim_inspector?.status === report.status);
}
