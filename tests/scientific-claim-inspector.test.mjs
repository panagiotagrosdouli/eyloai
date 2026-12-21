import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CLAIM_SOURCES, claimReportMatchesInputs, inspectScientificClaim, normalizeClaimText, verifyScientificClaimSave } from '../src/lib/scientific-claim-inspector.mjs';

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
  const report = { ...inspectScientificClaim('A bounded claim', []), generated_at: '2026-12-20T00:00:00Z' };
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

test('a report can be saved only against the claim and exact evidence it inspected', () => {
  const claim = 'Canopy reduces neighborhood heat exposure';
  const a = { id: 'a', title: 'Canopy and heat', abstract: 'Heat exposure decreases with canopy.', doi: '10.1000/a' };
  const b = { id: 'b', title: 'Canopy and heat', abstract: 'Heat exposure decreases with canopy.', doi: '10.1000/b' };
  const report = { ...inspectScientificClaim(claim, [a]), generated_at: '2026-12-20T00:00:00Z' };
  assert.deepEqual(report.evidence_ids, ['a']);
  assert.ok(claimReportMatchesInputs(report, '  ' + claim + '  ', [a]));
  assert.equal(claimReportMatchesInputs(report, claim + ' in winter', [a]), false);
  assert.equal(claimReportMatchesInputs(report, claim, [b]), false);
  assert.equal(claimReportMatchesInputs(report, claim, [{ ...a, abstract: 'Different evidence' }]), false);
  assert.equal(claimReportMatchesInputs(report, claim, []), false);
  const tampered = { ...report, evidence_ids: ['b'] };
  const receipt = value => ({ id: 'p', user_id: 'u', claim_inspector: value });
  assert.equal(verifyScientificClaimSave(receipt(tampered), 'p', 'u', report), false);
  assert.equal(verifyScientificClaimSave(receipt(tampered), 'p', 'u', tampered), false);
  assert.equal(verifyScientificClaimSave(receipt({ ...report, evidence: [{ ...report.evidence[0], doi: '10.1000/wrong' }] }), 'p', 'u', report), false);
  assert.equal(verifyScientificClaimSave(receipt(JSON.parse(JSON.stringify(report))), 'p', 'u', report), true);
  assert.equal(claimReportMatchesInputs(JSON.parse(JSON.stringify(report)), claim, [a]), true);
});

test('the evidence cap reports analyzed ids only, and over-cap or duplicate inputs cannot be saved', () => {
  const claim = 'Canopy reduces neighborhood heat exposure';
  const sources = Array.from({ length: MAX_CLAIM_SOURCES + 1 }, (_, index) => ({ id: String(index), title: 'Canopy and heat exposure' }));
  const report = inspectScientificClaim(claim, sources);
  assert.equal(report.evidence_ids.length, MAX_CLAIM_SOURCES);
  assert.equal(report.evidence.length, MAX_CLAIM_SOURCES);
  assert.equal(claimReportMatchesInputs(report, claim, sources), false);
  assert.equal(claimReportMatchesInputs(report, claim, sources.slice(0, MAX_CLAIM_SOURCES)), true);
  const duplicate = inspectScientificClaim(claim, [sources[0], sources[0]]);
  assert.equal(claimReportMatchesInputs(duplicate, claim, [sources[0], sources[0]]), false);
  assert.equal(claimReportMatchesInputs(inspectScientificClaim('short', []), 'short', []), false);
});
