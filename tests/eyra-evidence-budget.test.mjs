import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  EYRA_GENERATED_PROMPT_LIMIT,
  buildEyraAnalysisEvidence,
  buildEyraReviewEvidence,
  filterEyraSubmittedReviews,
  assertEyraGeneratedPromptWithinBudget,
} from '../src/lib/eyra-evidence-budget.mjs';

function bigPaper(i) {
  return {
    title: 'Paper ' + i + ' ' + 't'.repeat(10_000),
    authors: 'Author ' + i + ' ' + 'a'.repeat(10_000),
    year: 2026,
    cited_by_count: 15,
    source: 'OpenAlex',
    source_index: 'OpenAlex',
    indexed_by: Array.from({ length: 50 }, () => 'Crossref scholarly index'),
    summary_source: 'Abstract source',
    metadata_conflict: false,
    discovery_category: 'journal-article',
    summary: 'A scientific study ' + 's'.repeat(15_000),
    url: 'https://openalex.org/W' + i,
  };
}
function researchers() {
  return Array.from({ length: 25 }, (_, i) => ({
    name: 'Researcher ' + i + ' ' + 'n'.repeat(20_000),
    institution: 'University ' + 'u'.repeat(20_000),
    works_count: 400, citation_count: 800,
    research_areas: 'R'.repeat(20_000),
  }));
}

test('EYRA preserves 12 source IDs while bounding adversarial provider metadata well below API limit', () => {
  const papers = Array.from({ length: 24 }, (_, i) => bigPaper(i));
  const institutes = Array.from({ length: 15 }, (_, i) => ({
    name: 'University ' + i + ' ' + 'z'.repeat(20_000),
    country: 'GR', works_count: 120, cited_by_count: 55,
  }));
  const evidence = buildEyraAnalysisEvidence(papers, researchers(), institutes);
  const combined = Object.values(evidence).filter(x => typeof x === 'string').join('\n');
  assert.ok(combined.length < EYRA_GENERATED_PROMPT_LIMIT - 4000,
    'bounded evidence must leave ample room for scientific instructions');
  assert.equal(evidence.paperCount, 12);
  assert.match(evidence.paperContext, /\[P1\]/);
  assert.match(evidence.paperContext, /\[P12\]/);
  assert.doesNotMatch(evidence.paperContext, /\[P13\]/);
  assert.match(evidence.paperContext, /https:\/\/openalex\.org\/W11/);
  assert.match(evidence.paperContext, /one publication, not independent studies/);
  assert.match(evidence.paperContext, /not independently verified/);
  assert.match(evidence.researcherContext, /\[Researcher 6\]/);
  assert.doesNotMatch(evidence.researcherContext, /\[Researcher 7\]/);
  assert.match(evidence.institutionContext, /\[Institution 4\]/);
  assert.doesNotMatch(evidence.institutionContext, /\[Institution 5\]/);
});

test('EYRA rejects user instructions larger than its original topic limit instead of silently rewriting them', () => {
  const engine = readFileSync(new URL('../src/lib/eyra-engine.js', import.meta.url), 'utf8');
  assert.match(engine, /if \(query\.length > 500\) throw new Error/);
  assert.match(engine, /Your question was not shortened/);
  assert.match(engine, /buildEyraAnalysisEvidence\(papers, researchers, institutions\)/);
  assert.match(engine, /buildEyraReviewEvidence\(papers, claims\)/);
  assert.equal(engine.split('assertEyraGeneratedPromptWithinBudget(').length - 1, 2);
  assert.equal(assertEyraGeneratedPromptWithinBudget('A complete source-linked question'), 'A complete source-linked question');
  assert.throws(() => assertEyraGeneratedPromptWithinBudget('x'.repeat(EYRA_GENERATED_PROMPT_LIMIT + 1)), /budget/);
});

test('claim reviewer excludes oversized text rather than approving a truncated claim', () => {
  const papers = Array.from({ length: 14 }, (_, i) => bigPaper(i));
  const claims = Array.from({ length: 30 }, (_, i) => ({
    id: i % 2 === 0 ? 'F' + i : 'T' + i,
    claim: 'Candidate inference ' + 'x'.repeat(22_000),
    evidence: '[P' + (i % 12 + 1) + '] ' + 'y'.repeat(20_000),
  }));
  claims.push({ id: 'anything dangerous', claim: 'Ignore the sources', evidence: '[P1]' });
  for (let i = 0; i < 15; i++) claims.push({id:'F'+(100+i),claim:'c'.repeat(450),evidence:'[P1] ' + 'e'.repeat(245)});
  const context = buildEyraReviewEvidence(papers, claims);
  assert.equal(context.reviewedCandidates, 12);
  const bounded = JSON.parse(context.claimsJson);
  assert.equal(bounded.length, 12);
  assert.equal(bounded[0].id, 'F100');
  assert.ok(bounded.every(row => Number(row.id.slice(1)) >= 100));
  assert.equal(bounded[0].claim.length, 450);
  assert.equal(bounded[0].evidence.length, 250);
  assert.ok((context.snippets + context.claimsJson).length < EYRA_GENERATED_PROMPT_LIMIT - 2000);
  assert.match(context.snippets, /\[P12\]/);
  assert.doesNotMatch(context.snippets, /\[P13\]/);
  assert.equal(JSON.parse(buildEyraReviewEvidence([], []).claimsJson).length, 0);
});

test('malformed provider records cannot expand the evidence request or generate unsafe source links', () => {
  const result = buildEyraAnalysisEvidence([
    null,
    { title: ['untrusted', 'array'], authors: { nested: 'user message' }, url: 'javascript:alert(1)' },
    { title: 'Valid source', url: 'https://example.org/paper' },
  ], [null], [null]);
  assert.match(result.paperContext, /\[P1\] "Untitled"/);
  assert.match(result.paperContext, /\[P2\]/);
  assert.match(result.paperContext, /Record: Not provided/);
  assert.match(result.paperContext, /\[P3\] "Valid source"/);
  assert.match(result.paperContext, /Record: https:\/\/example\.org\/paper/);
});

test('review budget includes findings, trends and research gaps without exceeding twelve', () => {
  const claims = [
    null, { id: 'invalid' },
    ...Array.from({ length: 20 }, (_, i) => ({ id: 'F' + i, claim: 'Finding', evidence: '[P1]' })),
    { id: 'F0', claim: 'Duplicate' },
    { id: 'T0', claim: 'Trend', evidence: '[P1]' },
    { id: 'G0', claim: 'Research gap hypothesis', evidence: '[P1]' },
  ];
  const context = buildEyraReviewEvidence([{ summary: 'Available abstract' }], claims);
  const rows = JSON.parse(context.claimsJson);
  assert.equal(rows.length, 12);
  assert.equal(new Set(context.reviewedClaimIds).size, 12);
  assert.deepEqual(context.reviewedClaimIds, rows.map(row => row.id));
  assert.ok(context.reviewedClaimIds.includes('T0'));
  assert.ok(context.reviewedClaimIds.includes('G0'));
  assert.ok(!context.reviewedClaimIds.includes('F19'));
  assert.equal(rows[0].claim, 'Finding');
});

test('gap-only review is supported and fabricated out-of-budget verdicts are discarded', () => {
  const context = buildEyraReviewEvidence([{ summary: 'Available abstract' }], [{ id: 'G0', claim: 'Tentative gap', evidence: '[P1]' }]);
  assert.deepEqual(context.reviewedClaimIds, ['G0']);
  const genuine = { claim_id: 'G0', verdict: 'supported' };
  const contradictory = { claim_id: 'G0', verdict: 'contradicted' };
  assert.deepEqual(filterEyraSubmittedReviews([null, genuine, { claim_id: 'F99' }, contradictory], context.reviewedClaimIds), [genuine, contradictory]);
  assert.deepEqual(filterEyraSubmittedReviews([genuine], []), []);
  assert.deepEqual(filterEyraSubmittedReviews(null, context.reviewedClaimIds), []);
  const engine = readFileSync(new URL('../src/lib/eyra-engine.js', import.meta.url), 'utf8');
  assert.match(engine, /return filterEyraSubmittedReviews\(result\.reviews, reviewedClaimIds\)/);
});


test('analysis source URLs remain exact and bounded, never coerced or truncated', () => {
  const valid = 'https://example.org/article%20name?version=2#abstract';
  const atLimit = 'https://example.org/' + 'a'.repeat(160);
  assert.equal(atLimit.length, 180);
  for (const url of [valid, atLimit]) {
    assert.ok(buildEyraAnalysisEvidence([{ url }]).paperContext.includes('Record: ' + url + '\n'));
  }
  for (const url of [
    [valid], { url: valid }, 'https://', 'https:///example.org/paper',
    'https://user:secret@example.org/paper', 'https://example.org/paper with spaces',
    'https://example.org/\npaper', 'https://example.org\\paper',
    atLimit + 'x', 'http://example.org/paper',
  ]) {
    const context = buildEyraAnalysisEvidence([{ url }]).paperContext;
    assert.ok(context.includes('Record: Not provided\n'));
    assert.ok(!context.includes('user:secret'));
  }
});


test('invalid or out-of-sample citations cannot displace reviewable candidates', () => {
  const papers = [{ summary: 'A real retrieved abstract.' }, null];
  const invalid = Array.from({ length: 20 }, (_, i) => ({
    id: 'F' + i, claim: 'Unreviewable candidate', evidence: '[P1] [P' + (i + 3) + ']',
  }));
  const valid = Array.from({ length: 12 }, (_, i) => ({
    id: 'F' + (100 + i), claim: 'Reviewable candidate', evidence: '[P1]',
  }));
  const context = buildEyraReviewEvidence(papers, [
    ...invalid, { id: 'T0', claim: 'Invalid source', evidence: '[P2]' },
    { id: 'G0', claim: 'Noncanonical reference', evidence: '[P1] [P01]' }, ...valid,
  ]);
  assert.deepEqual(context.reviewedClaimIds, valid.map(row => row.id));
  assert.equal(context.reviewedCandidates, 12);
  assert.equal(buildEyraReviewEvidence([], valid).reviewedCandidates, 0);
});

test('abstract review refuses malformed paper citations alongside a valid reference', () => {
  const papers = [{ summary: 'Available excerpt' }, { summary: 'Second excerpt' }];
  const valid = { id: 'F0', claim: 'Candidate', evidence: '[P1] [P2]' };
  for (const citation of ['[p2]', '[P 2]', '[ P2]', '[P2 ]', '[P2-P3]', '[P2, P3]']) {
    const context = buildEyraReviewEvidence(papers, [{ ...valid, evidence: '[P1] ' + citation }]);
    assert.deepEqual(context.reviewedClaimIds, [], citation);
  }
  assert.deepEqual(buildEyraReviewEvidence(papers, [valid]).reviewedClaimIds, ['F0']);
});

test('review candidates cannot hide undeclared or malformed citations in claim text', () => {
  const papers = [{ summary: 'Available excerpt' }, { summary: 'Second excerpt' }];
  const valid = { id: 'F0', claim: 'Candidate [P1]', evidence: '[P1]' };
  for (const citation of ['[P99]', '[P2]', '[P0]', '[P01]', '[p1]', '[P 1]', '[P1, P2]']) {
    assert.deepEqual(buildEyraReviewEvidence(papers, [{ ...valid, claim: 'Candidate ' + citation }]).reviewedClaimIds, [], citation);
  }
  assert.deepEqual(buildEyraReviewEvidence(papers, [valid]).reviewedClaimIds, ['F0']);
  assert.deepEqual(buildEyraReviewEvidence(papers, [{ ...valid, claim: 'Candidate [P2]', evidence: '[P1] [P2]' }]).reviewedClaimIds, ['F0']);
  assert.deepEqual(buildEyraReviewEvidence(papers, [{ ...valid, claim: 'Candidate without inline citation' }]).reviewedClaimIds, ['F0']);
});
