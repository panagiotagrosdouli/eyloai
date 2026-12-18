import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { evaluateReleaseReadiness, RELEASE_CHECKS } from '../src/lib/release-readiness.mjs';
const commit = 'a'.repeat(40);
const now = Date.parse('2026-11-13T12:01:00Z');
function reviewedFixture() {
  const target = { environment: 'staging', supabase_ref: 'abcdefghijklmnopqrst', owner_confirmed: true, connector_verified: true, vercel_team_id: 'team_fixture', vercel_project_id: 'prj_fixture', vercel_deployment_id: 'dpl_previewOne', deployment_environment: 'preview', deployment_sha: commit, manifest_sha: commit };
  return { schema_version: 1, scope: 'research-workspace-v1', commit, target,
    checks: Object.fromEntries(RELEASE_CHECKS.map(([id, scope, assertions]) => [id, {
      status: 'PASS', scope, commit, executed_at: '2026-11-13T12:00:00Z', evidence: 'https://github.com/panagiotagrosdouli/eyloai/actions/runs/1', reviewed_by: 'Unit-test fixture only, not live evidence',
      assertions: Object.fromEntries(assertions.map(assertion => [assertion, true])),
      supabase_ref: target.supabase_ref, vercel_project_id: target.vercel_project_id, vercel_deployment_id: target.vercel_deployment_id,
      test_user_ids: ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'],
      metrics: { queries: 5, covered_queries: 5, human_reviewed_queries: 5, factual_claims: 5, independently_reviewed_claims: 5, abstract_only_distinguished: true }, expert_reviewer_ids: ['expert-fixture-one', 'expert-fixture-two'], expert_adjudication_complete: true, test_mode: true, livemode: false,
    }])) };
}
const evaluate = input => evaluateReleaseReadiness(input, { expectedCommit: commit, now });
test('complete compatible synthetic evidence only enables owner review, never production authorization', () => {
  const result = evaluate(reviewedFixture());
  assert.equal(result.decision, 'READY_FOR_OWNER_REVIEW');
  assert.equal(result.production_authorized, false);
});
test('local fixtures and an empty ledger cannot establish hosted acceptance even with green status fields', () => {
  const input = reviewedFixture();
  input.checks.auth.scope = 'local-fixture';
  assert.equal(evaluate(input).decision, 'NO-GO');
  assert.equal(evaluate({}).decision, 'NO-GO');
});
test('live EYLO and unrelated connected database identities are rejected as staging', () => {
  for (const ref of ['kbzjngpzxpniaumlupaa', 'umzrggayitzfgrrofjnw', 'eqgukmgmmbpxjstleipe']) {
    const input = reviewedFixture(); input.target.supabase_ref = ref;
    assert.equal(evaluate(input).decision, 'NO-GO');
  }
});
test('stale or future reports, unknown deployment identity and a different commit are rejected', () => {
  for (const date of ['2026-10-01T00:00:00Z', '2026-12-01T00:00:00Z']) {
    const input = reviewedFixture(); input.checks.auth.executed_at = date;
    assert.equal(evaluate(input).decision, 'NO-GO');
  }
  const input = reviewedFixture(); input.target.deployment_sha = 'b'.repeat(40);
  assert.equal(evaluate(input).decision, 'NO-GO');
});
test('same-account isolation fixtures and reports from another project cannot pass', () => {
  const input = reviewedFixture(); input.checks.isolation.test_user_ids = ['a', 'a'];
  assert.equal(evaluate(input).decision, 'NO-GO');
  input.checks.isolation.test_user_ids = ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002']; input.checks.isolation.vercel_project_id = 'prj_other';
  assert.equal(evaluate(input).decision, 'NO-GO');
});
test('hosted evidence cannot be reused on another Preview rebuilt from the same commit', () => {
  const input = reviewedFixture();
  input.checks.auth.vercel_deployment_id = 'dpl_previewTwo';
  const result = evaluate(input);
  const auth = result.checks.find(check => check.id === 'auth');
  assert.equal(result.decision, 'NO-GO');
  assert.equal(auth.reported_status, 'PASS');
  assert.equal(auth.status, 'BLOCKED');
  assert.match(auth.reasons.join(' '), /exact Vercel Preview deployment ID/);

  delete input.target.vercel_deployment_id;
  delete input.checks.auth.vercel_deployment_id;
  assert.match(evaluate(input).identity_issues.join(' '), /immutable Vercel Preview deployment ID/);
});

test('recorded outcomes remain distinguishable without granting acceptance', () => {
  const input = reviewedFixture();
  input.checks.auth.status = 'FAIL';
  input.checks.files.status = 'BLOCKED';
  input.checks.eyra.status = 'NOT_RUN';
  delete input.checks.projects;
  input.checks.funding.status = 'unexpected';
  const result = evaluate(input);
  const value = id => result.checks.find(check => check.id === id);
  assert.deepEqual(['auth', 'files', 'eyra', 'projects', 'funding'].map(id => value(id).reported_status),
    ['FAIL', 'BLOCKED', 'NOT_RUN', 'NOT_RUN', 'UNKNOWN']);
  assert.ok(['auth', 'files', 'eyra', 'projects', 'funding'].every(id => value(id).status === 'BLOCKED'));
  assert.equal(result.decision, 'NO-GO');
});

test('alternate casing cannot make one staging test identity count as two', () => {
  const input = reviewedFixture();
  input.checks.isolation.test_user_ids = [
    'aba00000-0000-4000-8000-000000000001',
    'ABA00000-0000-4000-8000-000000000001',
  ];
  assert.equal(evaluate(input).decision, 'NO-GO');
});

test('the current 3/5 retrieval coverage or missing human review cannot be relabeled as release ready', () => {
  const input = reviewedFixture(); input.checks.research.metrics.covered_queries = 3;
  assert.equal(evaluate(input).decision, 'NO-GO');
  input.checks.research.metrics.covered_queries = 5; input.checks.research.metrics.human_reviewed_queries = 0;
  assert.equal(evaluate(input).decision, 'NO-GO');
});
test('scientific quality cannot pass on bibliographic retrieval scores alone', () => {
  const input = reviewedFixture();
  input.checks.scientific_quality.expert_reviewer_ids = ['expert-fixture-one'];
  assert.equal(evaluate(input).decision, 'NO-GO');
  input.checks.scientific_quality.expert_reviewer_ids = ['expert-fixture-one', 'expert-fixture-two'];
  input.checks.scientific_quality.metrics.abstract_only_distinguished = false;
  assert.equal(evaluate(input).decision, 'NO-GO');
  input.checks.scientific_quality.metrics.abstract_only_distinguished = true;
  input.checks.scientific_quality.metrics.independently_reviewed_claims = 3;
  assert.equal(evaluate(input).decision, 'NO-GO');
  input.checks.scientific_quality.metrics.independently_reviewed_claims = 5;
  input.checks.scientific_quality.expert_adjudication_complete = false;
  assert.equal(evaluate(input).decision, 'NO-GO');
});

test('live Stripe mode and deletion without revoked sessions are rejected despite PASS labels', () => {
  const input = reviewedFixture(); input.checks.stripe.livemode = true;
  assert.equal(evaluate(input).decision, 'NO-GO');
  input.checks.stripe.livemode = false; input.checks.privacy.assertions.sessions_revoked = false;
  assert.equal(evaluate(input).decision, 'NO-GO');
});
test('missing evidence, unreviewed reports and arbitrary or credential-bearing links cannot satisfy a gate', () => {
  for (const evidence of ['', 'https://user:password@example.org/report', 'docs/release/evidence/../private.json']) {
    const input = reviewedFixture(); input.checks.auth.evidence = evidence;
    assert.equal(evaluate(input).decision, 'NO-GO');
  }
  const input = reviewedFixture(); input.checks.legal_pilot.reviewed_by = '';
  assert.equal(evaluate(input).decision, 'NO-GO');
});

test('CLI fails closed on syntactically valid falsy JSON instead of exiting successfully without a report', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'eylo-release-evidence-'));
  try {
    const path = join(directory, 'evidence.json');
    for (const input of [null, false, 0, '']) {
      await writeFile(path, JSON.stringify(input));
      const result = spawnSync(process.execPath, ['scripts/check-release-readiness.mjs', path], { encoding: 'utf8' });
      assert.equal(result.status, 1);
      assert.equal(JSON.parse(result.stdout).decision, 'NO-GO');
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('case variants of one scientific reviewer cannot count as independent reviewers', () => {
  const input = reviewedFixture();
  input.checks.scientific_quality.expert_reviewer_ids = ['expert-fixture-one', 'EXPERT-FIXTURE-ONE'];
  const result = evaluate(input);
  assert.equal(result.decision, 'NO-GO');
  assert.match(result.checks.find(check => check.id === 'scientific_quality').reasons.join(' '), /two distinct/);
});

test('infrastructure identifiers must be strings rather than coercible arrays', () => {
  for (const key of ['supabase_ref', 'vercel_team_id', 'vercel_project_id']) {
    const input = reviewedFixture();
    input.target[key] = [input.target[key]];
    for (const report of Object.values(input.checks)) {
      if (key in report) report[key] = input.target[key];
    }
    assert.equal(evaluate(input).decision, 'NO-GO');
  }
});

test('release evidence rejects foreign CI repositories and malformed run identities', () => {
  for (const evidence of [
    'https://github.com/example/fixture/actions/runs/1',
    'https://github.com/panagiotagrosdouli/eyloai/actions/runs/0',
    'https://github.com/panagiotagrosdouli/eyloai/actions/runs/1?attempt=2',
  ]) {
    const input = reviewedFixture();
    input.checks.ci.evidence = evidence;
    assert.equal(evaluate(input).decision, 'NO-GO');
    assert.match(evaluate(input).checks.find(check => check.id === 'ci').reasons.join(' '), /exact EYLO repository/);
  }
  const input = reviewedFixture();
  input.checks.ci.evidence = 'docs/release/evidence/fixture.json';
  assert.equal(evaluate(input).decision, 'READY_FOR_OWNER_REVIEW');
});

test('acceptance timestamps must include time and zone and must not normalize invalid dates', () => {
  for (const [date, clock] of [
    ['2026-11-13', now],
    ['2026-11-13T12:00:00', now],
    ['2026-11-13T24:00:00Z', Date.parse('2026-11-14T01:00:00Z')],
    ['2026-02-30T12:00:00Z', Date.parse('2026-03-02T12:01:00Z')],
    ['2026-11-13T12:00:00+24:00', now],
  ]) {
    const input = reviewedFixture();
    input.checks.ci.executed_at = date;
    const result = evaluateReleaseReadiness(input, {expectedCommit: commit, now: clock});
    assert.equal(result.checks.find(check => check.id === 'ci').status, 'BLOCKED');
    assert.match(result.checks.find(check => check.id === 'ci').reasons.join(' '), /missing, stale or dated in the future/);
  }
  for (const date of ['2026-11-13T12:00:00.123Z', '2026-11-13T14:00:00+02:00']) {
    const input = reviewedFixture();
    input.checks.ci.executed_at = date;
    assert.equal(evaluate(input).decision, 'READY_FOR_OWNER_REVIEW');
  }
});

test('impossible human-reviewed query totals cannot pass research release acceptance', () => {
  const input = reviewedFixture();
  input.checks.research.metrics.human_reviewed_queries = 6;
  assert.equal(evaluate(input).decision, 'NO-GO');
});
test('coercible array commit identifiers are not exact source SHA strings', () => {
  const input = reviewedFixture();
  input.commit = [commit];
  for (const report of Object.values(input.checks)) report.commit = input.commit;
  input.target.deployment_sha = input.commit;
  input.target.manifest_sha = input.commit;
  assert.equal(evaluateReleaseReadiness(input, { expectedCommit: input.commit, now }).decision, 'NO-GO');
});
