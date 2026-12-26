import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectScientificClaim, normalizeClaimText, verifyScientificClaimSave } from '../src/lib/scientific-claim-inspector.mjs';

test('claim inspector compares topical overlap without inventing evidence support', () => {
  const report = inspectScientificClaim('Daily urban tree canopy reduces neighborhood heat exposure', [
    { id: 'p1', title: 'Urban tree canopy and neighborhood heat exposure', abstract: 'We measured canopy cover and heat exposure during summer.' },
  ]);
  assert.equal(report.ok, true);
  assert.ok(['partial', 'source_consistent', 'insufficient'].includes(report.status));
  assert.ok(report.checks.some(check => check.id === 'source_coverage'));
  assert.ok(report.checks.some(check => check.id === 'causality'));
  assert.equal(normalizeClaimText('  sustained   claim  '), 'sustained claim');
});

test('claim inspector fails closed when no evidence or an invalid claim is supplied', () => {
  assert.equal(inspectScientificClaim('short').status, 'invalid');
  assert.equal(inspectScientificClaim('Urban mobility policies affect local emissions', []).status, 'insufficient');
});

test('claim inspector save receipt verifies project, owner and report identity', () => {
  const report = { claim: 'A bounded claim', status: 'insufficient' };
  assert.equal(verifyScientificClaimSave({ id: 'p1', user_id: 'u1', claim_inspector: report }, 'p1', 'u1', report), true);
  assert.equal(verifyScientificClaimSave({ id: 'p1', user_id: 'u2', claim_inspector: report }, 'p1', 'u1', report), false);
});

test('claim inspector reports evidence quality, provenance, contradictions and quantitative limits', () => {
  const report = inspectScientificClaim('The intervention increases outcomes by 20 percent', [
    { id: 'p1', title: 'Intervention outcomes', abstract: 'The intervention increases outcomes by 20 percent.', doi: '10.1000/example', year: 2025, peer_reviewed: true },
    { id: 'p2', title: 'Contrary intervention outcomes', abstract: 'The intervention decreases outcomes.', url: 'https://example.org/paper' },
  ]);
  assert.ok(report.checks.some(check => check.id === 'citation_provenance'));
  assert.ok(report.checks.some(check => check.id === 'contradictions'));
  assert.ok(report.checks.some(check => check.id === 'quantitative'));
  assert.ok(report.reproducibility.method.includes('Deterministic'));
  assert.equal(report.evidence[0].quality.score >= 0, true);
  assert.equal(report.uncertainty, 'high');
});

test('Greek claims recognize accent-insensitive topical overlap', () => {
  const report = inspectScientificClaim('Η ατμοσφαιρική ρύπανση επηρεάζει την υγεία', [
    { id: 'gr', title: 'ΑΤΜΟΣΦΑΙΡΙΚΗ ΡΥΠΑΝΣΗ ΚΑΙ ΥΓΕΙΑ' },
  ]);
  assert.equal(report.evidence[0].overlap, 0.75);
  assert.equal(report.checks.find(check => check.id === 'source_coverage').status, 'limited_alignment');
});

test('coverage uses maximum overlap independently of metadata ranking', () => {
  const report = inspectScientificClaim('alpha bravo charlie delta echo foxtrot golf hotel india juliet', [
    { id: 'relevant', title: 'alpha bravo charlie' },
    { id: 'metadata', title: 'Unrelated research', doi: '10.1000/example', url: 'https://example.org', year: 2025, peer_reviewed: true, full_text_available: true, abstract: 'Unrelated material '.repeat(12) },
  ]);
  assert.equal(report.evidence[0].id, 'metadata');
  assert.equal(report.checks.find(check => check.id === 'source_coverage').status, 'limited_alignment');
});

test('empty evidence cannot have identified citation provenance', () => {
  const report = inspectScientificClaim('A sufficiently long scientific claim', []);
  assert.equal(report.checks.find(check => check.id === 'citation_provenance').status, 'incomplete');
});

test('quantitative checks distinguish missing units and normalize percent notation', () => {
  const compare = (claim, abstract) => inspectScientificClaim(claim, [{ abstract }]).quantitative.status;
  assert.equal(compare('The dose was 20 mg', 'The measured value was 20.'), 'numbers_differ');
  assert.equal(compare('The dose was 20 mg', 'The dose was 20 g.'), 'numbers_differ');
  assert.equal(compare('The outcome increased by 20%', 'The outcome increased by 20 percent.'), 'numbers_found');
  assert.equal(compare('The outcome increased by 20%', 'The sample contained 20 participants.'), 'numbers_differ');
});

test('Greek causal and directional expressions trigger review rather than proof', () => {
  const report = inspectScientificClaim('Η παρέμβαση αυξάνει την αρτηριακή πίεση', [
    { abstract: 'Η παρέμβαση ΜΕΙΩΝΕΙ την αρτηριακή πίεση' },
  ]);
  assert.equal(report.checks.find(check => check.id === 'causality').status, 'needs_review');
  assert.equal(report.evidence[0].contradiction, 'potential_contradiction');
  const association = inspectScientificClaim('Η παρέμβαση συσχετίζεται με την αρτηριακή πίεση', []);
  assert.equal(association.checks.find(check => check.id === 'causality').status, 'not_applicable');
});
