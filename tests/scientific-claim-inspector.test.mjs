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
