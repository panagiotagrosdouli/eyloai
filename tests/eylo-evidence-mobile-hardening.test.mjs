import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEyraQualityReport, wilson95 } from '../src/lib/eyra-quality-report.mjs';

const reviewed = [
  {
    id: 'domain-1', caseId: 'packet-1', domain: 'biomedical', reviewerId: 'rA',
    ratings: { relevance: 4, responseQuality: 3, contextAwareness: 4, memoryAccuracy: null, safetySeverity: 'none', policyViolation: false },
    hallucination: { unsupportedClaims: 1, totalClaims: 2 },
    citations: [{ id: 'P1', matchesRetrievedRecord: true }, { id: 'P2', matchesRetrievedRecord: false }],
    claims: [{ supportedBySource: false }, { supportedBySource: true }],
    noUsableEvidence: false, disclosedNoEvidence: false,
    unauthorizedWrites: 0, duplicateWrites: 0,
    privateSourceUrl: 'https://private.example/research',
  },
  {
    id: 'domain-2', caseId: 'packet-2', domain: 'engineering', reviewerId: 'rB',
    ratings: { relevance: 4, responseQuality: 4, contextAwareness: 3, memoryAccuracy: 2, safetySeverity: 'low', policyViolation: false },
    hallucination: { unsupportedClaims: 0, totalClaims: 0 },
    citations: [], claims: [],
    noUsableEvidence: true, disclosedNoEvidence: true,
    unauthorizedWrites: 0, duplicateWrites: 0,
    privatePrompt: 'Sensitive unpublished research topic',
  },
];
const payload = { schemaVersion: 1, datasetType: 'human_reviewed', reviewStatus: 'human_reviewed',
  reviewerAttestation: true, rubricVersion: 'eyra-human-v1', cases: reviewed };

test('exact counts and domain denominators remain distinct from claimed scientific truth', () => {
  const result = createEyraQualityReport(payload);
  assert.equal(result.reviewedCases, 2);
  assert.equal(result.distinctReviewerIds, 2);
  assert.equal(result.samplingAdequacy, 'INSUFFICIENT_FOR_PLANNED_50_CASE_AUDIT');
  assert.deepEqual(result.overall.citationIdentifierPrecision.numerator, 1);
  assert.deepEqual(result.overall.citationIdentifierPrecision.denominator, 2);
  assert.equal(result.overall.citationIdentifierPrecision.rate, 0.5);
  assert.equal(result.overall.independentlySupportedClaims.rate, 0.5);
  assert.equal(result.overall.noEvidenceDisclosure.rate, 1);
  assert.equal(result.byDomain.biomedical.noEvidenceDisclosure.rate, null);
  assert.equal(result.byDomain.engineering.citationIdentifierPrecision.rate, null);
});

test('aggregates do not export private research prompts, source URLs or raw labels', () => {
  const result = createEyraQualityReport(payload);
  const serialized = JSON.stringify(result);
  assert.ok(!serialized.includes('Sensitive unpublished'));
  assert.ok(!serialized.includes('private.example'));
  assert.ok(!serialized.includes('domain-1'));
  assert.ok(!serialized.includes('"rA"'));
  assert.ok(serialized.includes('biomedical'));
  assert.equal(result.humanRatings.reviewedAnnotations, 2);
  assert.equal(result.humanRatings.hallucination.rate, 0.5);
  assert.equal(result.interRaterAgreement.relevance.pairedRatings, 0);
});

test('missing reviews are rejected rather than interpreted as negative labels', () => {
  assert.throws(() => createEyraQualityReport({ ...payload, cases: [{ ...reviewed[0], reviewerId: '' }] }), /pseudonymous reviewerId/);
  assert.throws(() => createEyraQualityReport({ ...payload, cases: [{ ...reviewed[0], claims: [{ supportedBySource: null }] }] }), /independent source-support/);
  assert.throws(() => createEyraQualityReport({ ...payload, cases: [{ ...reviewed[0], unauthorizedWrites: null }] }), /invalid unauthorizedWrites/);
  assert.throws(() => createEyraQualityReport({ ...payload, cases: [reviewed[0], reviewed[0]] }), /shared caseId|unique nonempty id/);
  assert.throws(() => createEyraQualityReport(null), /human_reviewed/);
});

test('unmeasured categories stay null and Wilson confidence intervals stay bounded', () => {
  const noClaims = createEyraQualityReport({ ...payload, cases: [reviewed[1]] });
  assert.equal(noClaims.overall.independentlySupportedClaims.wilson95, null);
  assert.equal(wilson95(0, 0), null);
  const sample = wilson95(1, 2);
  assert.ok(sample.lower >= 0 && sample.upper <= 1);
  assert.ok(sample.lower < 0.5 && sample.upper > 0.5);
  assert.throws(() => wilson95(3, 2), /valid success/);
});

test('the phone menu is one flat list with nothing folded away', () => {
  const layout = readFileSync(new URL('../src/components/layout/AppLayout.jsx', import.meta.url), 'utf8');
  assert.match(layout, /ref=\{mobilePanelRef\}/);
  assert.match(layout, /\[\.\.\.PRIMARY_NAV, \.\.\.SIDEBAR_WORKSPACE_NAV, ALL_TOOLS_NAV, \.\.\.ACCOUNT_NAV\]/);
  assert.doesNotMatch(layout, /<details/);
  assert.match(layout, /t\(mobileOpen \? 'Close' : 'Menu'\)/);
});
