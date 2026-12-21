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

test('quantities preserve sign and units, report source IDs and omit original private text', () => {
  const sources = ['20', '20mg', '-20%', '20 percent'].map((value, i) => ({
    id: 's' + i, title: 'Seasonal rainfall', abstract: 'Private snippet ' + value, updated_date: '2026-03-04',
  }));
  const report = inspectScientificClaim('Seasonal rainfall changed by 20%', sources);
  assert.deepEqual(report.quantitative.source_values, [{ source_id: 's3', value: 20, unit: 'percent' }]);
  assert.equal(report.evidence[0].revision, '2026-03-04');
  assert.deepEqual(report.evidence[0].text_fields, ['title', 'abstract']);
  assert.ok(!JSON.stringify(report).includes('Private snippet'));
  assert.equal(inspectScientificClaim('Seasonal rainfall changed by 20%', sources.slice(0, 3)).quantitative.status, 'numbers_differ');
});

test('unrelated papers cannot supply quantities, directional evidence or citation quality', () => {
  const report = inspectScientificClaim('Seasonal rainfall increases by 100 percent', [
    { id: 'p', title: 'Farm employment decreases by 100 percent', url: 'javascript:alert(1)', doi: 'unverified' },
  ]);
  assert.equal(report.quantitative.status, 'not_verifiable');
  assert.equal(report.evidence[0].contradiction, 'unclear');
  assert.equal(report.evidence[0].quality.score, 0);
  assert.equal(report.checks.find(c => c.id === 'citation_provenance').status, 'incomplete');
  assert.equal(inspectScientificClaim('Seasonal rainfall increases').checks.find(c => c.id === 'citation_provenance').status, 'incomplete');
});

test('non-Latin overlap works and excessive source selection never silently truncates', () => {
  const claim = '\u03b1\u03c3\u03c4\u03b9\u03ba\u03cc \u03c0\u03c1\u03ac\u03c3\u03b9\u03bd\u03bf';
  const source = { id: 'a', title: claim };
  assert.equal(inspectScientificClaim(claim, [source]).evidence[0].overlap, 1);
  assert.equal(inspectScientificClaim(claim, Array(13).fill(source)).ok, false);
});

test('claim receipt rejects swapped evidence and altered provenance under the same claim and status', () => {
  const report = inspectScientificClaim('Seasonal rainfall increases', [{ id: 'x', title: 'Seasonal rainfall', doi: '10.1000/example' }]);
  const verify = claim_inspector => verifyScientificClaimSave({ id: 'p', user_id: 'u', claim_inspector }, 'p', 'u', report);
  assert.equal(verify(Object.fromEntries(Object.entries(report).reverse())), true);
  assert.equal(verify({ ...report, evidence_ids: ['y'] }), false);
  assert.equal(verify({ ...report, evidence: [{ ...report.evidence[0], doi: '10.1000/other' }] }), false);
});
