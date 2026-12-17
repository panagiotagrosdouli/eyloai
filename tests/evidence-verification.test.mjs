import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewableClaims, selectExcerptSupportedClaims } from '../src/lib/evidence-verification.mjs';

const papers = [
  { summary: 'The model reduced trajectory error on the held-out pedestrian test set.', url: 'https://doi.org/10.1234/example' },
  { summary: 'This study investigated multimodal intersections using fixed roadside cameras.', url: 'https://example.org/paper2' },
];
const analysis = {
  key_findings: [
    { finding: 'The model reduced error', evidence: 'Paper [P1]', confidence: 'HIGH' },
    { finding: 'An unsupported claim', evidence: 'Paper [P2]', confidence: 'HIGH' },
    { finding: 'Only a researcher cite', evidence: 'Scholar [Researcher 1]', confidence: 'HIGH' },
  ],
  trends: [{ description: 'Intersections with multiple agents were investigated', evidence: '[P2]', title: 'Traffic sensing' }],
};

test('selects only paper-cited claims for semantic review', () => {
  assert.deepEqual(reviewableClaims(analysis).map(item => item.id), ['F0', 'F1', 'T0']);
});

test('accepts a model-assessed claim only with an exact excerpt from its cited abstract', () => {
  const output = selectExcerptSupportedClaims(analysis, [{
    claim_id: 'F0', verdict: 'supported', source_id: 'P1',
    quote: 'reduced trajectory error on the held-out pedestrian test set',
  }], papers);
  assert.equal(output.key_findings.length, 1);
  assert.equal(output.key_findings[0].source_id, '[P1]');
  assert.equal(output.trends.length, 0);
  assert.equal(output.evidence_review.claims_retained, 1);
});

test('does not trust invented quotations, uncited sources, or non-supported verdicts', () => {
  const output = selectExcerptSupportedClaims(analysis, [
    { claim_id: 'F0', verdict: 'supported', source_id: 'P1', quote: 'random fabricated quote that never appeared' },
    { claim_id: 'F0', verdict: 'supported', source_id: 'P2', quote: papers[1].summary },
    { claim_id: 'F1', verdict: 'unsupported', source_id: 'P2', quote: papers[1].summary },
    { claim_id: 'F1', verdict: 'supported', source_id: 'P99', quote: papers[1].summary },
    { claim_id: 'F2', verdict: 'supported', source_id: 'P1', quote: papers[0].summary },
  ], papers);
  assert.equal(output.key_findings.length, 0);
});

test('rejects unsupported source text and fails closed when review is missing', () => {
  const output = selectExcerptSupportedClaims(analysis, null, papers);
  assert.deepEqual(output.key_findings, []);
  assert.deepEqual(output.trends, []);
  assert.equal(output.evidence_review.claims_checked, 3);
});

test('allows trend with a source-matching excerpt but never claims scientific proof', () => {
  const output = selectExcerptSupportedClaims(analysis, [{
    claim_id: 'T0', verdict: 'supported', source_id: 'P2',
    quote: 'investigated multimodal intersections using fixed roadside cameras',
  }], papers);
  assert.equal(output.trends.length, 1);
  assert.match(output.trends[0].evidence_review_label, /not independent verification/);
});

test('does not accept excerpts from paper titles when no abstract supports them', () => {
  const output = selectExcerptSupportedClaims(analysis, [{
    claim_id: 'F0', verdict: 'supported', source_id: 'P1', quote: papers[0].summary,
  }], [{ title: papers[0].summary, summary: '', url: 'https://example.org' }]);
  assert.equal(output.key_findings.length, 0);
});

test('research-gap hypotheses require a literal excerpt from a cited abstract', () => {
  const candidateAnalysis = {
    research_gaps: [
      'A candidate question about held-out pedestrian testing [P1]',
      'A broad claim that no studies exist [P99]',
      'A gap without a cited record',
    ],
  };
  assert.deepEqual(reviewableClaims(candidateAnalysis).map(item => item.id), ['G0', 'G1']);

  const output = selectExcerptSupportedClaims(candidateAnalysis, [
    { claim_id: 'G0', verdict: 'supported', source_id: 'P1', quote: 'held-out pedestrian test set' },
    { claim_id: 'G1', verdict: 'supported', source_id: 'P1', quote: papers[0].summary },
  ], papers);
  assert.deepEqual(output.research_gaps, [candidateAnalysis.research_gaps[0]]);
  assert.equal(output.evidence_review.claims_checked, 2);
  assert.equal(output.evidence_review.claims_retained, 1);
});

test('a contradictory cited excerpt withholds a research-gap hypothesis', () => {
  const candidateAnalysis = { research_gaps: ['Possible gap [P1] [P2]'] };
  const support = { claim_id: 'G0', verdict: 'supported', source_id: 'P1', quote: papers[0].summary };
  const contradiction = { claim_id: 'G0', verdict: 'contradicted', source_id: 'P2', quote: papers[1].summary };
  for (const reviews of [[support, contradiction], [contradiction, support]]) {
    const output = selectExcerptSupportedClaims(candidateAnalysis, reviews, papers);
    assert.deepEqual(output.research_gaps, []);
    assert.equal(output.evidence_review.claims_with_conflicting_evidence, 1);
  }
});

test('rejects a quote that is trivially short', () => {
  const output = selectExcerptSupportedClaims(analysis, [{
    claim_id: 'F0', verdict: 'supported', source_id: 'P1', quote: 'reduced trajectory',
  }], papers);
  assert.equal(output.key_findings.length, 0);
});

test('accepts a literal excerpt inside the actual 260-character review window', () => {
  const tail = 'Improved retention across the cohort.';
  const longAbstract = 'x'.repeat(220) + ' ' + tail;
  const output = selectExcerptSupportedClaims(analysis, [{
    claim_id: 'F0', verdict: 'supported', source_id: 'P1', quote: tail,
  }], [{ summary: longAbstract, url: 'https://example.org/full-abstract' }]);
  assert.equal(output.key_findings.length, 1);
  assert.equal(output.key_findings[0].source_excerpt, tail);
});

test('a literal contradictory excerpt prevents retaining a claim regardless of review order', () => {
  const input = { key_findings: [{ finding: 'The intervention works', evidence: '[P1] [P2]' }] };
  const support = { claim_id: 'F0', verdict: 'supported', source_id: 'P1', quote: papers[0].summary };
  const contradiction = { claim_id: 'F0', verdict: 'contradicted', source_id: 'P2', quote: papers[1].summary };
  for (const reviews of [[support, contradiction], [contradiction, support]]) {
    const result = selectExcerptSupportedClaims(input, reviews, papers);
    assert.equal(result.key_findings.length, 0);
    assert.equal(result.evidence_review.claims_with_conflicting_evidence, 1);
  }
  const result = selectExcerptSupportedClaims(input, [support, { ...contradiction, quote: 'fabricated contradictory excerpt' }], papers);
  assert.equal(result.key_findings.length, 1);
});

test('unreviewable findings, trends and research gaps cannot bypass the empty review path', async () => {
  const uncited = {
    key_findings: [{ finding: 'Unsupported finding', evidence: 'unverified' }],
    trends: [{ title: 'Unverified trend', description: 'Unverified trend', evidence: '' }],
    research_gaps: ['No studies exist on this topic'],
  };
  assert.deepEqual(reviewableClaims(uncited), []);
  const assessed = selectExcerptSupportedClaims(uncited, [], papers);
  assert.deepEqual(assessed.key_findings, []);
  assert.deepEqual(assessed.trends, []);
  assert.deepEqual(assessed.research_gaps, []);
  const { readFile } = await import('node:fs/promises');
  const engine = await readFile(new URL('../src/lib/eyra-engine.js', import.meta.url), 'utf8');
  assert.match(engine, /else \{\s*\/\/ Missing or malformed citations[\s\S]*?aiAnalysis = \{ \.\.\.aiAnalysis, key_findings: \[\], trends: \[\], research_gaps: \[\] \};\s*evidenceReview = \{ status: 'no_reviewable_claims'/);
});

test('reports separate retained, disputed, and unaccepted candidate counts', () => {
  const input = {key_findings:[
    {finding:'Retained',evidence:'[P1]'},
    {finding:'Contradicted',evidence:'[P2]'},
    {finding:'Not assessed',evidence:'[P1]'},
  ]};
  const r = selectExcerptSupportedClaims(input,[
    {claim_id:'F0',verdict:'supported',source_id:'P1',quote:papers[0].summary},
    {claim_id:'F1',verdict:'contradicted',source_id:'P2',quote:papers[1].summary},
  ],papers);
  assert.equal(r.evidence_review.claims_retained,1);
  assert.equal(r.evidence_review.claims_with_conflicting_evidence,1);
  assert.equal(r.evidence_review.claims_without_accepted_excerpt,1);
});
test('does not expose malformed, credential-bearing or non-HTTPS evidence URLs', () => {
  for (const url of ['https://user:pass@example.org/paper','https://','javascript:alert(1)','http://example.org']) {
    const r=selectExcerptSupportedClaims(analysis,[{claim_id:'F0',verdict:'supported',source_id:'P1',quote:papers[0].summary}],[{...papers[0],url}]);
    assert.equal(r.key_findings[0].source_url,'');
  }
});

test('rejects unseen, case-changed, whitespace-changed and coerced quotations', () => {
  const source = 'The intervention improved  retention across the full study cohort.';
  const tail = 'A different outcome was reported after the review window.';
  const paper = {summary:source+' '.repeat(200)+tail,url:'https://example.org/study'};
  const review = {claim_id:'F0',verdict:'supported',source_id:'P1',quote:source};
  assert.equal(selectExcerptSupportedClaims(analysis,[review],[paper]).key_findings.length,1);
  for (const patch of [{quote:tail},{quote:source.toUpperCase()},{quote:source.replace('  ',' ')},{quote:[source]},{source_id:['P1']}]) {
    assert.equal(selectExcerptSupportedClaims(analysis,[{...review,...patch}],[paper]).key_findings.length,0);
  }
  assert.equal(selectExcerptSupportedClaims({key_findings:[{finding:'x'.repeat(451),evidence:'[P1]'}]},[review],[paper]).key_findings.length,0);
  assert.equal(selectExcerptSupportedClaims({key_findings:[{finding:'Claim',evidence:['[P1]']}]},[review],[paper]).key_findings.length,0);
});


test('a real supporting excerpt cannot hide additional invalid paper references', () => {
  const review = { claim_id: 'F0', verdict: 'supported', source_id: 'P1', quote: papers[0].summary };
  for (const citation of ['[P0]', '[P01]', '[P3]', '[P999999999999999999999]', '[P13]']) {
    const result = selectExcerptSupportedClaims({ key_findings: [{ finding: 'Claim', evidence: '[P1] ' + citation }] }, [review], papers);
    assert.equal(result.key_findings.length, 0, citation);
    assert.equal(result.evidence_review.claims_without_accepted_excerpt, 1);
  }
  const input = { key_findings: [{ finding: 'Claim', evidence: '[P1] [P2]' }] };
  assert.equal(selectExcerptSupportedClaims(input, [review], [papers[0], null]).key_findings.length, 0);
  assert.equal(selectExcerptSupportedClaims(input, [review], papers).key_findings.length, 1);
});

test('malformed analysis payloads fail closed and research gaps require positive canonical paper IDs', () => {
  for (const input of [null, [], 42, 'invalid']) {
    assert.deepEqual(reviewableClaims(input), []);
    const result = selectExcerptSupportedClaims(input, [], papers);
    assert.deepEqual(result.key_findings, []);
    assert.deepEqual(result.trends, []);
    assert.deepEqual(result.research_gaps, []);
    assert.equal(result.evidence_review.claims_checked, 0);
  }
  assert.deepEqual(reviewableClaims({ research_gaps: ['Invalid [P0]', 'Invalid [P01]'] }), []);
});


test('retained evidence links preserve the exact bounded source URL supplied to analysis', async () => {
  const { buildEyraAnalysisEvidence } = await import('../src/lib/eyra-evidence-budget.mjs');
  const review = { claim_id: 'F0', verdict: 'supported', source_id: 'P1', quote: papers[0].summary };
  const exact = 'HTTPS://EXAMPLE.org/article%20name?version=2#abstract';
  const boundary = 'https://example.org/' + 'a'.repeat(160);
  for (const url of [exact, boundary]) {
    const paper = { ...papers[0], url };
    assert.ok(buildEyraAnalysisEvidence([paper]).paperContext.includes('Record: ' + url + '\n'));
    const output = selectExcerptSupportedClaims(analysis, [review], [paper]);
    assert.equal(output.key_findings[0].source_url, url);
  }
  for (const url of [boundary + 'a', ' https://example.org/paper', 'https:///example.org/paper',
    'https://user:pass@example.org/paper', 'https://example.org/a b',
    'https://example.org/a\\b', 'https://example.org/a\nb', [exact]]) {
    const paper = { ...papers[0], url };
    assert.ok(buildEyraAnalysisEvidence([paper]).paperContext.includes('Record: Not provided\n'));
    const output = selectExcerptSupportedClaims(analysis, [review], [paper]);
    assert.equal(output.key_findings[0].source_url, '');
    assert.equal(output.key_findings[0].source_excerpt, papers[0].summary);
  }
});

test('literal excerpts do not validate claims with additional malformed paper citation shapes', () => {
  const review = { claim_id: 'F0', verdict: 'supported', source_id: 'P1', quote: papers[0].summary };
  for (const citation of ['[p2]', '[P 2]', '[ P2]', '[P2 ]', '[P2-P3]', '[P2, P3]']) {
    const input = { key_findings: [{ finding: 'Claim', evidence: '[P1] ' + citation }] };
    assert.deepEqual(selectExcerptSupportedClaims(input, [review], papers).key_findings, [], citation);
  }
});

test('a genuine evidence excerpt cannot validate undeclared inline finding or trend citations', () => {
  const supported = { verdict: 'supported', source_id: 'P1', quote: papers[0].summary };
  for (const citation of ['[P99]', '[P2]', '[P0]', '[P01]', '[p1]', '[P 1]', '[P1, P2]']) {
    const input = {
      key_findings: [{ finding: 'Finding ' + citation, evidence: '[P1]' }],
      trends: [{ description: 'Trend ' + citation, evidence: '[P1]' }],
    };
    const result = selectExcerptSupportedClaims(input, [{ ...supported, claim_id: 'F0' }, { ...supported, claim_id: 'T0' }], papers);
    assert.deepEqual(result.key_findings, [], citation);
    assert.deepEqual(result.trends, [], citation);
    assert.equal(result.evidence_review.claims_without_accepted_excerpt, 2);
  }
  const input = { key_findings: [{ finding: 'Finding [P1]', evidence: '[P1]' }], trends: [{ description: 'Trend [P2]', evidence: '[P1] [P2]' }] };
  const result = selectExcerptSupportedClaims(input, [{ ...supported, claim_id: 'F0' }, { ...supported, claim_id: 'T0' }], papers);
  assert.equal(result.key_findings.length, 1);
  assert.equal(result.trends.length, 1);
});
